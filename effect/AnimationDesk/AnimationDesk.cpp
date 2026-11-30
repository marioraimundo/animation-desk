#include "AnimationDesk.h"

#include <string>
#include <vector>
#include <map>
#include <fstream>
#include <sstream>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <memory>
#include <mutex>
#include <atomic>
#include <filesystem>
#include <chrono>

#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"

struct AD_Drawing {
    std::string name;
    std::string path;
    int duration = 1;
};

enum AD_BlendMode {
    AD_BLEND_NORMAL = 0,
    AD_BLEND_MULTIPLY,
    AD_BLEND_SCREEN,
    AD_BLEND_ADD
};

struct AD_Layer {
    std::string id;
    std::string name;
    std::string color;
    bool visible = true;
    bool locked = false;
    double opacity = 1.0;
    int blend = AD_BLEND_NORMAL;
    std::vector<AD_Drawing> drawings;
};

struct AD_Manifest {
    int width = 0;
    int height = 0;
    int fps = 24;
    int frameCount = 0;
    std::string sceneName;
    std::vector<AD_Layer> layers;
};

struct AD_Image {
    int width = 0;
    int height = 0;
    ULONGLONG mtime = 0;
    std::vector<unsigned char> rgba;
};

static std::string Trim(const std::string& value)
{
    size_t start = value.find_first_not_of(" \t\r\n");
    if (start == std::string::npos) return "";
    size_t end = value.find_last_not_of(" \t\r\n");
    return value.substr(start, end - start + 1);
}

static std::vector<std::string> SplitTabs(const std::string& line)
{
    std::vector<std::string> parts;
    size_t start = 0;
    while (true) {
        size_t pos = line.find('\t', start);
        if (pos == std::string::npos) {
            parts.push_back(line.substr(start));
            break;
        }
        parts.push_back(line.substr(start, pos - start));
        start = pos + 1;
    }
    return parts;
}

static std::string GetDefaultProjectDir()
{
    char profile[MAX_PATH] = { 0 };
    DWORD length = GetEnvironmentVariableA("USERPROFILE", profile, MAX_PATH);
    if (!length) {
        return "C:\\AnimationDesk\\project";
    }
    return std::string(profile) + "\\Documents\\AnimationDesk\\project";
}

static std::string GetProjectsRootDir()
{
    char profile[MAX_PATH] = { 0 };
    DWORD length = GetEnvironmentVariableA("USERPROFILE", profile, MAX_PATH);
    if (!length) return "";
    return std::string(profile) + "\\Documents\\AnimationDesk\\projects";
}

// Cada nova instância do efeito ganha uma pasta própria, para não reabrir o
// projeto/animação de outro sólido. Efeitos já existentes mantêm a pasta salva
// no sequence_data.
static std::string CreateUniqueProjectDir()
{
    std::string root = GetProjectsRootDir();
    if (root.empty()) return "";

    try {
        std::filesystem::create_directories(root);

        SYSTEMTIME st;
        GetLocalTime(&st);
        char stamp[64];
        sprintf_s(stamp, sizeof(stamp), "%04d%02d%02d-%02d%02d%02d-%03d",
            st.wYear, st.wMonth, st.wDay,
            st.wHour, st.wMinute, st.wSecond, st.wMilliseconds);

        std::string base = root + "\\project_" + stamp;
        std::string candidate = base;
        int suffix = 1;
        while (std::filesystem::exists(candidate)) {
            candidate = base + "_" + std::to_string(suffix++);
        }
        std::filesystem::create_directories(candidate);
        return candidate;
    } catch (...) {
        return "";
    }
}

static void WriteCompSettings(PF_InData* in_data, const std::string& projectDir);
static void RequestCompPreview(const std::string& projectDir);

std::string AD_GetProjectDir(PF_InData* in_data)
{
    if (in_data && in_data->sequence_data) {
        AD_SequenceData* seq = reinterpret_cast<AD_SequenceData*>(DH(in_data->sequence_data));
        if (seq && seq->magic == AD_SEQ_MAGIC &&
            seq->projectDir[0] != 0 && seq->projectDir[1] == ':') {
            return std::string(seq->projectDir);
        }
    }
    return GetDefaultProjectDir();
}

std::wstring AD_GetProjectDirW(PF_InData* in_data)
{
    std::string dir = AD_GetProjectDir(in_data);
    if (dir.empty()) return L"";
    int length = MultiByteToWideChar(CP_ACP, 0, dir.c_str(), -1, NULL, 0);
    if (length <= 0) return L"";
    std::wstring result(length, L'\0');
    MultiByteToWideChar(CP_ACP, 0, dir.c_str(), -1, &result[0], length);
    if (!result.empty() && result.back() == L'\0') {
        result.pop_back();
    }
    return result;
}

bool AD_SetProjectDir(PF_InData* in_data, const std::wstring& path)
{
    if (!in_data || !in_data->sequence_data || path.empty()) return false;
    AD_SequenceData* seq = reinterpret_cast<AD_SequenceData*>(DH(in_data->sequence_data));
    if (!seq) return false;
    seq->magic = AD_SEQ_MAGIC;
    int length = WideCharToMultiByte(
        CP_ACP, 0, path.c_str(), -1, seq->projectDir, sizeof(seq->projectDir), NULL, NULL);
    return length > 0;
}

static std::string GetManifestPath(const std::string& projectDir)
{
    return projectDir + "\\project.tsv";
}

static bool ParseManifest(AD_Manifest& manifest, std::string& error, const std::string& projectDir)
{
    std::ifstream file(GetManifestPath(projectDir).c_str());
    if (!file.is_open()) {
        error = "project.tsv not found";
        return false;
    }

    std::string version;
    std::getline(file, version);
    if (version.size() >= 3 &&
        (unsigned char)version[0] == 0xEF &&
        (unsigned char)version[1] == 0xBB &&
        (unsigned char)version[2] == 0xBF) {
        version = version.substr(3);
    }
    if (Trim(version) != "V1") {
        error = "unsupported manifest version";
        return false;
    }

    std::string line;
    while (std::getline(file, line)) {
        if (line.empty()) continue;
        std::vector<std::string> parts = SplitTabs(line);
        if (parts.empty()) continue;

        if (parts[0] == "C" && parts.size() >= 6) {
            manifest.width = std::max(1, atoi(parts[1].c_str()));
            manifest.height = std::max(1, atoi(parts[2].c_str()));
            manifest.fps = std::max(1, atoi(parts[3].c_str()));
            manifest.frameCount = std::max(1, atoi(parts[4].c_str()));
            manifest.sceneName = parts[5];
        } else if (parts[0] == "L" && parts.size() >= 6) {
            AD_Layer layer;
            layer.id = parts[1];
            layer.name = parts[2];
            layer.color = parts[3];
            layer.visible = parts[4] == "1";
            layer.locked = parts[5] == "1";
            if (parts.size() >= 7 && !parts[6].empty()) {
                double value = atof(parts[6].c_str()) / 100.0;
                if (value < 0.0) value = 0.0;
                if (value > 1.0) value = 1.0;
                layer.opacity = value;
            }
            if (parts.size() >= 8) {
                const std::string& blend = parts[7];
                if (blend == "multiply") layer.blend = AD_BLEND_MULTIPLY;
                else if (blend == "screen") layer.blend = AD_BLEND_SCREEN;
                else if (blend == "add") layer.blend = AD_BLEND_ADD;
                else layer.blend = AD_BLEND_NORMAL;
            }
            manifest.layers.push_back(layer);
        } else if (parts[0] == "D" && parts.size() >= 5) {
            for (size_t i = 0; i < manifest.layers.size(); i++) {
                if (manifest.layers[i].id == parts[1]) {
                    AD_Drawing drawing;
                    drawing.name = parts[2];
                    drawing.path = parts[3];
                    drawing.duration = std::max(1, atoi(parts[4].c_str()));
                    manifest.layers[i].drawings.push_back(drawing);
                    break;
                }
            }
        }
    }

    if (manifest.width <= 0 || manifest.height <= 0 || manifest.fps <= 0 || manifest.frameCount <= 0) {
        error = "invalid manifest header";
        return false;
    }

    return true;
}

static bool GetFileMTime(const std::string& path, ULONGLONG& mtime)
{
    WIN32_FILE_ATTRIBUTE_DATA data;
    if (!GetFileAttributesExA(path.c_str(), GetFileExInfoStandard, &data)) {
        return false;
    }
    mtime = ((ULONGLONG)data.ftLastWriteTime.dwHighDateTime << 32) |
            (ULONGLONG)data.ftLastWriteTime.dwLowDateTime;
    return true;
}

static std::shared_ptr<AD_Image> GetImage(const std::string& path)
{
    static std::map<std::string, std::shared_ptr<AD_Image>> cache;
    static std::mutex cacheMutex;

    ULONGLONG mtime = 0;
    if (!GetFileMTime(path, mtime)) {
        return nullptr;
    }

    std::lock_guard<std::mutex> lock(cacheMutex);

    std::map<std::string, std::shared_ptr<AD_Image>>::iterator existing = cache.find(path);
    if (existing != cache.end() && existing->second->mtime == mtime) {
        return existing->second;
    }

    int width = 0;
    int height = 0;
    int channels = 0;
    unsigned char* pixels = stbi_load(path.c_str(), &width, &height, &channels, 4);
    if (!pixels || width <= 0 || height <= 0) {
        if (pixels) stbi_image_free(pixels);
        return nullptr;
    }

    std::shared_ptr<AD_Image> image = std::make_shared<AD_Image>();
    image->width = width;
    image->height = height;
    image->mtime = mtime;
    image->rgba.assign(pixels, pixels + ((size_t)width * height * 4));
    stbi_image_free(pixels);

    cache[path] = image;
    return image;
}

static int GetFrameForTime(PF_InData* in_data, const AD_Manifest& manifest)
{
    double seconds = 0.0;
    if (in_data->time_scale > 0) {
        seconds = (double)in_data->current_time / (double)in_data->time_scale;
    }
    int frame = (int)std::floor(seconds * (double)manifest.fps + 0.5);
    if (frame < 0) frame = 0;
    if (frame >= manifest.frameCount) frame = manifest.frameCount - 1;
    return frame;
}

static const AD_Drawing* GetActiveDrawing(const AD_Layer& layer, int frame)
{
    int cursor = 0;
    for (size_t i = 0; i < layer.drawings.size(); i++) {
        int duration = std::max(1, layer.drawings[i].duration);
        if (frame >= cursor && frame < cursor + duration) {
            return &layer.drawings[i];
        }
        cursor += duration;
    }
    return nullptr;
}

static void CopyInputToOutput(PF_InData* in_data, PF_ParamDef* params[], PF_LayerDef* output)
{
    PF_EffectWorld* input = &params[AD_INPUT]->u.ld;
    int rows = std::min((int)output->height, (int)input->height);
    int cols = std::min((int)output->width, (int)input->width);

    if (PF_WORLD_IS_DEEP(output)) {
        PF_Pixel16* src = nullptr;
        PF_Pixel16* dst = nullptr;
        PF_GET_PIXEL_DATA16(input, NULL, &src);
        PF_GET_PIXEL_DATA16(output, NULL, &dst);
        if (!src || !dst) return;

        for (int y = 0; y < rows; y++) {
            PF_Pixel16* srcRow = (PF_Pixel16*)((char*)src + (size_t)y * input->rowbytes);
            PF_Pixel16* dstRow = (PF_Pixel16*)((char*)dst + (size_t)y * output->rowbytes);
            memcpy(dstRow, srcRow, (size_t)cols * sizeof(PF_Pixel16));
        }
    } else {
        PF_Pixel8* src = nullptr;
        PF_Pixel8* dst = nullptr;
        PF_GET_PIXEL_DATA8(input, NULL, &src);
        PF_GET_PIXEL_DATA8(output, NULL, &dst);
        if (!src || !dst) return;

        for (int y = 0; y < rows; y++) {
            PF_Pixel8* srcRow = (PF_Pixel8*)((char*)src + (size_t)y * input->rowbytes);
            PF_Pixel8* dstRow = (PF_Pixel8*)((char*)dst + (size_t)y * output->rowbytes);
            memcpy(dstRow, srcRow, (size_t)cols * sizeof(PF_Pixel8));
        }
    }
}

static void ClearOutput(PF_InData* in_data, PF_LayerDef* output)
{
    if (PF_WORLD_IS_DEEP(output)) {
        PF_Pixel16* dst = nullptr;
        PF_GET_PIXEL_DATA16(output, NULL, &dst);
        if (!dst) return;

        int width = (int)output->width;
        int height = (int)output->height;
        for (int y = 0; y < height; y++) {
            PF_Pixel16* row = (PF_Pixel16*)((char*)dst + (size_t)y * output->rowbytes);
            for (int x = 0; x < width; x++) {
                row[x].alpha = 0;
                row[x].red = 0;
                row[x].green = 0;
                row[x].blue = 0;
            }
        }
    } else {
        PF_Pixel8* dst = nullptr;
        PF_GET_PIXEL_DATA8(output, NULL, &dst);
        if (!dst) return;

        int width = (int)output->width;
        int height = (int)output->height;
        for (int y = 0; y < height; y++) {
            PF_Pixel8* row = (PF_Pixel8*)((char*)dst + (size_t)y * output->rowbytes);
            for (int x = 0; x < width; x++) {
                row[x].alpha = 0;
                row[x].red = 0;
                row[x].green = 0;
                row[x].blue = 0;
            }
        }
    }
}

static double BlendChannel(int blend, double backdrop, double source)
{
    switch (blend) {
        case AD_BLEND_MULTIPLY: return backdrop * source;
        case AD_BLEND_SCREEN: return backdrop + source - backdrop * source;
        case AD_BLEND_ADD: return std::min(1.0, backdrop + source);
        case AD_BLEND_NORMAL:
        default: return source;
    }
}

static void Composite8(PF_InData* in_data, PF_LayerDef* output, const AD_Image& image, double opacity, int blend)
{
    PF_Pixel8* dst = nullptr;
    PF_GET_PIXEL_DATA8(output, NULL, &dst);
    if (!dst) return;

    int outW = (int)output->width;
    int outH = (int)output->height;

    for (int y = 0; y < outH; y++) {
        PF_Pixel8* row = (PF_Pixel8*)((char*)dst + (size_t)y * output->rowbytes);
        int sy = (int)((double)y * image.height / outH);
        if (sy >= image.height) sy = image.height - 1;

        for (int x = 0; x < outW; x++) {
            int sx = (int)((double)x * image.width / outW);
            if (sx >= image.width) sx = image.width - 1;

            const unsigned char* src = &image.rgba[((size_t)sy * image.width + sx) * 4];
            int srcAlpha = (int)(src[3] * opacity);
            if (srcAlpha <= 0) continue;
            if (srcAlpha > 255) srcAlpha = 255;

            double as = srcAlpha / 255.0;
            double ab = row[x].alpha / 255.0;
            double outAlpha = as + ab * (1.0 - as);
            if (outAlpha <= 0.0) continue;

            double sr = src[0] / 255.0;
            double sg = src[1] / 255.0;
            double sb = src[2] / 255.0;
            double dr = row[x].red / 255.0;
            double dg = row[x].green / 255.0;
            double db = row[x].blue / 255.0;

            double br = BlendChannel(blend, dr, sr);
            double bg = BlendChannel(blend, dg, sg);
            double bb = BlendChannel(blend, db, sb);

            double coR = as * (1.0 - ab) * sr + as * ab * br + (1.0 - as) * ab * dr;
            double coG = as * (1.0 - ab) * sg + as * ab * bg + (1.0 - as) * ab * dg;
            double coB = as * (1.0 - ab) * sb + as * ab * bb + (1.0 - as) * ab * db;

            row[x].red = (unsigned char)std::max(0.0, std::min(255.0, coR / outAlpha * 255.0 + 0.5));
            row[x].green = (unsigned char)std::max(0.0, std::min(255.0, coG / outAlpha * 255.0 + 0.5));
            row[x].blue = (unsigned char)std::max(0.0, std::min(255.0, coB / outAlpha * 255.0 + 0.5));
            row[x].alpha = (unsigned char)std::max(0.0, std::min(255.0, outAlpha * 255.0 + 0.5));
        }
    }
}

static void Composite16(PF_InData* in_data, PF_LayerDef* output, const AD_Image& image, double opacity, int blend)
{
    PF_Pixel16* dst = nullptr;
    PF_GET_PIXEL_DATA16(output, NULL, &dst);
    if (!dst) return;

    int outW = (int)output->width;
    int outH = (int)output->height;

    for (int y = 0; y < outH; y++) {
        PF_Pixel16* row = (PF_Pixel16*)((char*)dst + (size_t)y * output->rowbytes);
        int sy = (int)((double)y * image.height / outH);
        if (sy >= image.height) sy = image.height - 1;

        for (int x = 0; x < outW; x++) {
            int sx = (int)((double)x * image.width / outW);
            if (sx >= image.width) sx = image.width - 1;

            const unsigned char* src = &image.rgba[((size_t)sy * image.width + sx) * 4];
            int srcAlpha = (int)(src[3] * 257 * opacity);
            if (srcAlpha <= 0) continue;
            if (srcAlpha > 65535) srcAlpha = 65535;

            double as = srcAlpha / 65535.0;
            double ab = row[x].alpha / 65535.0;
            double outAlpha = as + ab * (1.0 - as);
            if (outAlpha <= 0.0) continue;

            double sr = src[0] / 255.0;
            double sg = src[1] / 255.0;
            double sb = src[2] / 255.0;
            double dr = row[x].red / 65535.0;
            double dg = row[x].green / 65535.0;
            double db = row[x].blue / 65535.0;

            double br = BlendChannel(blend, dr, sr);
            double bg = BlendChannel(blend, dg, sg);
            double bb = BlendChannel(blend, db, sb);

            double coR = as * (1.0 - ab) * sr + as * ab * br + (1.0 - as) * ab * dr;
            double coG = as * (1.0 - ab) * sg + as * ab * bg + (1.0 - as) * ab * dg;
            double coB = as * (1.0 - ab) * sb + as * ab * bb + (1.0 - as) * ab * db;

            row[x].red = (unsigned short)std::max(0.0, std::min(65535.0, coR / outAlpha * 65535.0 + 0.5));
            row[x].green = (unsigned short)std::max(0.0, std::min(65535.0, coG / outAlpha * 65535.0 + 0.5));
            row[x].blue = (unsigned short)std::max(0.0, std::min(65535.0, coB / outAlpha * 65535.0 + 0.5));
            row[x].alpha = (unsigned short)std::max(0.0, std::min(65535.0, outAlpha * 65535.0 + 0.5));
        }
    }
}

static PF_Err About(PF_InData* in_data, PF_OutData* out_data)
{
    AEGP_SuiteHandler suites(in_data->pica_basicP);
    suites.ANSICallbacksSuite1()->sprintf(
        out_data->return_msg,
        "%s v%d.%d\r%s",
        STR(StrID_Name),
        AD_MAJOR_VERSION,
        AD_MINOR_VERSION,
        STR(StrID_Description));
    return PF_Err_NONE;
}

static PF_Err SequenceSetup(PF_InData* in_data, PF_OutData* out_data)
{
    if (out_data->sequence_data) {
        PF_DISPOSE_HANDLE(out_data->sequence_data);
    }

    out_data->sequence_data = PF_NEW_HANDLE(sizeof(AD_SequenceData));
    if (!out_data->sequence_data) {
        return PF_Err_INTERNAL_STRUCT_DAMAGED;
    }

    AD_SequenceData* seq = reinterpret_cast<AD_SequenceData*>(DH(out_data->sequence_data));
    memset(seq, 0, sizeof(AD_SequenceData));
    seq->magic = AD_SEQ_MAGIC;
    std::string defaultDir = CreateUniqueProjectDir();
    if (defaultDir.empty()) defaultDir = GetDefaultProjectDir();
    strncpy_s(seq->projectDir, sizeof(seq->projectDir), defaultDir.c_str(), _TRUNCATE);
    WriteCompSettings(in_data, defaultDir);
    return PF_Err_NONE;
}

static PF_Err SequenceSetdown(PF_InData* in_data, PF_OutData* out_data)
{
    if (in_data->sequence_data) {
        PF_DISPOSE_HANDLE(in_data->sequence_data);
    }
    out_data->sequence_data = NULL;
    return PF_Err_NONE;
}

static PF_Err SequenceResetup(PF_InData* in_data, PF_OutData* out_data)
{
    if (in_data->sequence_data) {
        out_data->sequence_data = PF_NEW_HANDLE(sizeof(AD_SequenceData));
        if (!out_data->sequence_data) {
            return PF_Err_INTERNAL_STRUCT_DAMAGED;
        }
        memcpy(
            DH(out_data->sequence_data),
            DH(in_data->sequence_data),
            sizeof(AD_SequenceData));
        AD_SequenceData* seq = reinterpret_cast<AD_SequenceData*>(DH(out_data->sequence_data));
        seq->magic = AD_SEQ_MAGIC;
        return PF_Err_NONE;
    }
    return SequenceSetup(in_data, out_data);
}

static PF_Err GetFlattenedSequenceData(PF_InData* in_data, PF_OutData* out_data)
{
    if (!in_data->sequence_data) {
        return PF_Err_INTERNAL_STRUCT_DAMAGED;
    }

    AEGP_SuiteHandler suites(in_data->pica_basicP);
    PF_Handle flatHandle = suites.HandleSuite1()->host_new_handle(sizeof(AD_SequenceData));
    if (!flatHandle) {
        return PF_Err_INTERNAL_STRUCT_DAMAGED;
    }

    AD_SequenceData* destination = reinterpret_cast<AD_SequenceData*>(
        suites.HandleSuite1()->host_lock_handle(flatHandle));
    if (!destination) {
        suites.HandleSuite1()->host_dispose_handle(flatHandle);
        return PF_Err_INTERNAL_STRUCT_DAMAGED;
    }

    AD_SequenceData* source = reinterpret_cast<AD_SequenceData*>(DH(in_data->sequence_data));
    memcpy(destination, source, sizeof(AD_SequenceData));
    destination->magic = AD_SEQ_MAGIC;

    out_data->sequence_data = flatHandle;
    suites.HandleSuite1()->host_unlock_handle(flatHandle);
    return PF_Err_NONE;
}

static void LogRenderDiagnostic(const std::string& line)
{
    static std::atomic<int> count(0);
    if (count.fetch_add(1) >= 40) return;

    char tempPath[MAX_PATH] = { 0 };
    DWORD length = GetTempPathA(MAX_PATH, tempPath);
    if (!length) return;

    static std::mutex logMutex;
    std::lock_guard<std::mutex> lock(logMutex);
    std::ofstream log((std::string(tempPath) + "AnimationDesk-render.log").c_str(), std::ios::app);
    if (log.is_open()) {
        log << line << "\n";
    }
}

static PF_Err GlobalSetup(PF_InData* in_data, PF_OutData* out_data)
{
    out_data->my_version = PF_VERSION(
        AD_MAJOR_VERSION,
        AD_MINOR_VERSION,
        AD_BUG_VERSION,
        AD_STAGE_VERSION,
        AD_BUILD_VERSION);

    out_data->out_flags = PF_OutFlag_CUSTOM_UI |
                          PF_OutFlag_PIX_INDEPENDENT |
                          PF_OutFlag_USE_OUTPUT_EXTENT |
                          PF_OutFlag_DEEP_COLOR_AWARE |
                          PF_OutFlag_NON_PARAM_VARY;

    out_data->out_flags2 = PF_OutFlag2_SUPPORTS_THREADED_RENDERING |
                           PF_OutFlag2_MUTABLE_RENDER_SEQUENCE_DATA_SLOWER |
                           PF_OutFlag2_SUPPORTS_GET_FLATTENED_SEQUENCE_DATA |
                           PF_OutFlag2_PARAM_GROUP_START_COLLAPSED_FLAG;

    return PF_Err_NONE;
}

static PF_Err ParamsSetup(PF_InData* in_data, PF_OutData* out_data)
{
    PF_Err err = PF_Err_NONE;
    PF_ParamDef def;

    AEFX_CLR_STRUCT(def);
    PF_ADD_CHECKBOX(STR(StrID_Enable_Param_Name), "", TRUE, 0, AD_ENABLE_DISK_ID);

    AEFX_CLR_STRUCT(def);
    PF_ADD_FLOAT_SLIDERX(
        STR(StrID_Opacity_Param_Name),
        0,
        100,
        0,
        100,
        100,
        PF_Precision_INTEGER,
        0,
        0,
        AD_OPACITY_DISK_ID);

    AEFX_CLR_STRUCT(def);
    PF_ADD_ARBITRARY2(
        STR(StrID_UI_Param_Name),
        AD_UI_WIDTH,
        AD_UI_HEIGHT,
        0,
        PF_PUI_CONTROL,
        0,
        AD_UI_DISK_ID,
        0);

    AEFX_CLR_STRUCT(def);
    PF_ADD_BUTTON(
        STR(StrID_Reload_Param_Name),
        STR(StrID_Reload_Param_Name),
        PF_PUI_NONE,
        PF_ParamFlag_SUPERVISE,
        AD_RELOAD_DISK_ID);

    AEFX_CLR_STRUCT(def);
    PF_ADD_TOPICX(
        STR(StrID_Advanced_Group_Name),
        PF_ParamFlag_START_COLLAPSED,
        AD_ADVANCED_START_DISK_ID);

    AEFX_CLR_STRUCT(def);
    PF_ADD_FLOAT_SLIDERX(
        STR(StrID_RefreshToken_Param_Name),
        0,
        100,
        0,
        100,
        0,
        PF_Precision_INTEGER,
        0,
        0,
        AD_REFRESH_TOKEN_DISK_ID);

    AEFX_CLR_STRUCT(def);
    PF_END_TOPIC(AD_ADVANCED_END_DISK_ID);

    if (!err) {
        PF_CustomUIInfo ci;
        AEFX_CLR_STRUCT(ci);
        ci.events = PF_CustomEFlag_EFFECT;
        ci.comp_ui_width = 0;
        ci.comp_ui_height = 0;
        ci.comp_ui_alignment = PF_UIAlignment_NONE;
        ci.layer_ui_width = AD_UI_WIDTH;
        ci.layer_ui_height = AD_UI_HEIGHT;
        ci.layer_ui_alignment = PF_UIAlignment_NONE;
        ci.preview_ui_width = 0;
        ci.preview_ui_height = 0;
        ci.preview_ui_alignment = PF_UIAlignment_NONE;

        err = (*(in_data->inter.register_ui))(in_data->effect_ref, &ci);
    }

    out_data->num_params = AD_NUM_PARAMS;
    return err;
}

struct AD_CompInfo {
    int width = 0;
    int height = 0;
    double fps = 0.0;
    int durationFrames = 0;
    bool valid = false;
};

static bool GetCompInfo(PF_InData* in_data, AD_CompInfo& info)
{
    info.width = (int)in_data->width;
    info.height = (int)in_data->height;
    if (in_data->time_step > 0) {
        info.fps = (double)in_data->time_scale / (double)in_data->time_step;
        info.durationFrames = (int)(in_data->total_time / in_data->time_step);
    }
    info.valid = info.width > 0 && info.height > 0 && info.fps > 0.0;

    AEGP_SuiteHandler suites(in_data->pica_basicP);
    AEGP_LayerH layerH = NULL;
    if (suites.PFInterfaceSuite1()->AEGP_GetEffectLayer(in_data->effect_ref, &layerH) != A_Err_NONE || !layerH) {
        return info.valid;
    }

    AEGP_CompH compH = NULL;
    if (suites.LayerSuite8()->AEGP_GetLayerParentComp(layerH, &compH) != A_Err_NONE || !compH) {
        return info.valid;
    }

    A_FpLong compFps = 0.0;
    if (suites.CompSuite11()->AEGP_GetCompFramerate(compH, &compFps) == A_Err_NONE && compFps > 0.0) {
        info.fps = (double)compFps;
    }

    AEGP_ProjectH projectH = NULL;
    if (suites.ProjSuite6()->AEGP_GetProjectByIndex(0, &projectH) != A_Err_NONE || !projectH) {
        return info.valid;
    }

    AEGP_ItemH itemH = NULL;
    if (suites.ItemSuite9()->AEGP_GetFirstProjItem(projectH, &itemH) != A_Err_NONE) {
        return info.valid;
    }

    while (itemH) {
        AEGP_ItemType itemType = AEGP_ItemType_NONE;
        if (suites.ItemSuite9()->AEGP_GetItemType(itemH, &itemType) == A_Err_NONE &&
            itemType == AEGP_ItemType_COMP) {
            AEGP_CompH candidate = NULL;
            if (suites.CompSuite11()->AEGP_GetCompFromItem(itemH, &candidate) == A_Err_NONE && candidate == compH) {
                A_long widthL = 0;
                A_long heightL = 0;
                if (suites.ItemSuite9()->AEGP_GetItemDimensions(itemH, &widthL, &heightL) == A_Err_NONE &&
                    widthL > 0 && heightL > 0) {
                    info.width = (int)widthL;
                    info.height = (int)heightL;
                }

                A_Time duration = { 0, 1 };
                if (suites.ItemSuite9()->AEGP_GetItemDuration(itemH, &duration) == A_Err_NONE &&
                    duration.scale > 0) {
                    double seconds = (double)duration.value / (double)duration.scale;
                    info.durationFrames = (int)std::lround(seconds * info.fps);
                }

                info.valid = info.width > 0 && info.height > 0 && info.fps > 0.0;
                break;
            }
        }

        AEGP_ItemH nextItem = NULL;
        if (suites.ItemSuite9()->AEGP_GetNextProjItem(projectH, itemH, &nextItem) != A_Err_NONE) break;
        itemH = nextItem;
    }

    return info.valid;
}

static void WriteCompSettings(PF_InData* in_data, const std::string& projectDir)
{
    if (projectDir.empty()) return;

    AD_CompInfo info;
    if (!GetCompInfo(in_data, info)) return;

    static std::mutex infoMutex;
    static AD_CompInfo lastInfo;
    static std::string lastDir;
    {
        std::lock_guard<std::mutex> lock(infoMutex);
        if (lastInfo.valid && lastDir == projectDir &&
            lastInfo.width == info.width &&
            lastInfo.height == info.height &&
            std::abs(lastInfo.fps - info.fps) < 0.0001 &&
            lastInfo.durationFrames == info.durationFrames) {
            return;
        }
        lastInfo = info;
        lastDir = projectDir;
    }

    try {
        std::filesystem::create_directories(projectDir);
    } catch (...) {
        return;
    }

    std::string path = projectDir + "\\comp.json";
    std::ofstream out(path.c_str(), std::ios::trunc);
    if (!out.is_open()) return;

    out << "{\n";
    out << "  \"width\": " << info.width << ",\n";
    out << "  \"height\": " << info.height << ",\n";
    out << "  \"fps\": " << info.fps << ",\n";
    out << "  \"durationFrames\": " << info.durationFrames << "\n";
    out << "}\n";
}

static std::string JsonEscape(const std::string& value)
{
    std::string out;
    out.reserve(value.size() + 8);
    for (size_t i = 0; i < value.size(); i++) {
        char c = value[i];
        if (c == '\\' || c == '"') out.push_back('\\');
        out.push_back(c);
    }
    return out;
}

static void RequestCompPreview(const std::string& projectDir)
{
    if (projectDir.empty()) return;

    char local[MAX_PATH] = { 0 };
    DWORD length = GetEnvironmentVariableA("LOCALAPPDATA", local, MAX_PATH);
    if (!length) return;

    std::string dir = std::string(local) + "\\AnimationDesk";
    try {
        std::filesystem::create_directories(dir);
    } catch (...) {
        return;
    }

    std::ofstream out((dir + "\\preview-request.json").c_str(), std::ios::trunc);
    if (!out.is_open()) return;
    long long now = std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::system_clock::now().time_since_epoch()).count();
    out << "{\n";
    out << "  \"token\": " << now << ",\n";
    out << "  \"requestedAt\": " << now << ",\n";
    out << "  \"projectDir\": \"" << JsonEscape(projectDir) << "\"\n";
    out << "}\n";
}

bool AD_NewProject(PF_InData* in_data)
{
    std::string dir = CreateUniqueProjectDir();
    if (dir.empty()) return false;
    std::wstring wide(dir.begin(), dir.end());
    if (!AD_SetProjectDir(in_data, wide)) return false;
    WriteCompSettings(in_data, dir);
    RequestCompPreview(dir);
    return true;
}

std::string AD_PrepareProjectForLaunch(PF_InData* in_data)
{
    std::string dir = AD_GetProjectDir(in_data);
    if (dir.empty()) return dir;

    std::string legacy = GetDefaultProjectDir();
    bool isLegacy = (_stricmp(dir.c_str(), legacy.c_str()) == 0);
    bool hasManifest = false;
    try {
        hasManifest = std::filesystem::exists(std::filesystem::path(dir) / "project.tsv");
    } catch (...) {
        hasManifest = false;
    }

    if (isLegacy || !hasManifest) {
        if (isLegacy) {
            std::string created = CreateUniqueProjectDir();
            if (!created.empty()) {
                std::wstring wide(created.begin(), created.end());
                if (AD_SetProjectDir(in_data, wide)) dir = created;
            }
        }
        WriteCompSettings(in_data, dir);
        RequestCompPreview(dir);
    }

    return dir;
}

static PF_Err Render(PF_InData* in_data, PF_OutData* out_data, PF_ParamDef* params[], PF_LayerDef* output)
{
    if (!params[AD_ENABLE]->u.bd.value) {
        CopyInputToOutput(in_data, params, output);
        return PF_Err_NONE;
    }

    // Only the Animation Desk artwork is visible; the source layer becomes transparent.
    ClearOutput(in_data, output);

    AD_Manifest manifest;
    std::string error;
    std::string projectDir = AD_GetProjectDir(in_data);
    LogRenderDiagnostic(
        "render dir=" + projectDir + " seq=" + (in_data->sequence_data ? "present" : "null"));
    if (!ParseManifest(manifest, error, projectDir)) {
        LogRenderDiagnostic("parse failed: " + error);
        return PF_Err_NONE;
    }
    LogRenderDiagnostic("parse ok layers=" + std::to_string((int)manifest.layers.size()));

    WriteCompSettings(in_data, projectDir);

    int frame = GetFrameForTime(in_data, manifest);
    double opacity = params[AD_OPACITY]->u.fs_d.value / 100.0;
    bool deep = PF_WORLD_IS_DEEP(output) != 0;

    for (int i = (int)manifest.layers.size() - 1; i >= 0; i--) {
        const AD_Layer& layer = manifest.layers[i];
        if (!layer.visible) continue;

        double layerOpacity = opacity * layer.opacity;
        if (layerOpacity <= 0.0) continue;

        const AD_Drawing* drawing = GetActiveDrawing(layer, frame);
        if (!drawing || drawing->path.empty()) continue;

        std::shared_ptr<AD_Image> image = GetImage(drawing->path);
        if (!image) continue;

        if (deep) {
            Composite16(in_data, output, *image, layerOpacity, layer.blend);
        } else {
            Composite8(in_data, output, *image, layerOpacity, layer.blend);
        }
    }

    return PF_Err_NONE;
}

static PF_Err UserChangedParam(
    PF_InData* in_data,
    PF_OutData* out_data,
    PF_ParamDef* params[],
    const PF_UserChangedParamExtra* extra)
{
    if (extra && extra->param_index == AD_RELOAD) {
        // Atualiza comp.json e pede ao painel CEP para recapturar o preview da comp.
        std::string projectDir = AD_GetProjectDir(in_data);
        WriteCompSettings(in_data, projectDir);
        RequestCompPreview(projectDir);
        // The app rewrites project.tsv and the PNGs; force AE to drop cached frames.
        out_data->out_flags |= PF_OutFlag_FORCE_RERENDER;
    }
    return PF_Err_NONE;
}

extern "C" DllExport
PF_Err PluginDataEntryFunction(
    PF_PluginDataPtr inPtr,
    PF_PluginDataCB inPluginDataCallBackPtr,
    SPBasicSuite* inSPBasicSuitePtr,
    const char* inHostName,
    const char* inHostVersion)
{
    PF_Err result = PF_Err_INVALID_CALLBACK;

    result = PF_REGISTER_EFFECT(
        inPtr,
        inPluginDataCallBackPtr,
        AD_EFFECT_NAME,
        AD_MATCH_NAME,
        AD_CATEGORY,
        AE_RESERVED_INFO);

    return result;
}

PF_Err EffectMain(
    PF_Cmd          cmd,
    PF_InData*      in_data,
    PF_OutData*     out_data,
    PF_ParamDef*    params[],
    PF_LayerDef*    output,
    void*           extra)
{
    PF_Err err = PF_Err_NONE;

    try {
        switch (cmd) {
            case PF_Cmd_ABOUT:
                err = About(in_data, out_data);
                break;

            case PF_Cmd_GLOBAL_SETUP:
                err = GlobalSetup(in_data, out_data);
                break;

            case PF_Cmd_SEQUENCE_SETUP:
                err = SequenceSetup(in_data, out_data);
                break;

            case PF_Cmd_SEQUENCE_SETDOWN:
                err = SequenceSetdown(in_data, out_data);
                break;

            case PF_Cmd_SEQUENCE_RESETUP:
                err = SequenceResetup(in_data, out_data);
                break;

            case PF_Cmd_GET_FLATTENED_SEQUENCE_DATA:
                err = GetFlattenedSequenceData(in_data, out_data);
                break;

            case PF_Cmd_PARAMS_SETUP:
                err = ParamsSetup(in_data, out_data);
                break;

            case PF_Cmd_RENDER:
                err = Render(in_data, out_data, params, output);
                break;

            case PF_Cmd_USER_CHANGED_PARAM:
                err = UserChangedParam(
                    in_data,
                    out_data,
                    params,
                    reinterpret_cast<const PF_UserChangedParamExtra*>(extra));
                break;

            case PF_Cmd_EVENT:
                err = HandleEvent(in_data, out_data, params, output, reinterpret_cast<PF_EventExtra*>(extra));
                break;

            default:
                break;
        }
    } catch (PF_Err& thrown_err) {
        err = thrown_err;
    }

    return err;
}
