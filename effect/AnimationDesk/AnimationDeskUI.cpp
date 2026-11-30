#include "AnimationDesk.h"

#include <string>

#ifdef AE_OS_WIN
#include <shellapi.h>
#include <shlobj.h>
#include <shobjidl.h>
#endif

static void CopyConvertStringLiteralIntoUTF16(const wchar_t* inputString, A_UTF16Char* destination)
{
#ifdef AE_OS_MAC
    int length = (int)wcslen(inputString);
    CFRange range = { 0, 256 };
    range.length = length;
    CFStringRef inputStringCFSR = CFStringCreateWithBytes(
        kCFAllocatorDefault,
        reinterpret_cast<const UInt8*>(inputString),
        length * sizeof(wchar_t),
        kCFStringEncodingUTF32LE,
        false);
    CFStringGetBytes(
        inputStringCFSR,
        range,
        kCFStringEncodingUTF16,
        0,
        false,
        reinterpret_cast<UInt8*>(destination),
        length * sizeof(A_UTF16Char),
        NULL);
    destination[length] = 0;
    CFRelease(inputStringCFSR);
#elif defined AE_OS_WIN
    size_t length = wcslen(inputString);
    wcscpy_s(reinterpret_cast<wchar_t*>(destination), length + 1, inputString);
#endif
}

static std::wstring GetCompanionAppPath()
{
    wchar_t profile[MAX_PATH] = { 0 };
    DWORD length = GetEnvironmentVariableW(L"USERPROFILE", profile, MAX_PATH);
    if (!length) return L"";
    return std::wstring(profile) + L"\\Documents\\AnimationDesk\\AnimationDesk.exe";
}

static std::wstring GetManifestPathW(PF_InData* in_data)
{
    return AD_GetProjectDirW(in_data) + L"\\project.tsv";
}

static bool PickProjectFolder(HWND owner, std::wstring& outPath)
{
    HRESULT initResult = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    bool shouldUninitialize = (initResult == S_OK);

    IFileOpenDialog* dialog = nullptr;
    HRESULT hr = CoCreateInstance(
        __uuidof(FileOpenDialog),
        NULL,
        CLSCTX_INPROC_SERVER,
        IID_PPV_ARGS(&dialog));

    bool ok = false;
    if (SUCCEEDED(hr) && dialog) {
        DWORD options = 0;
        if (SUCCEEDED(dialog->GetOptions(&options))) {
            dialog->SetOptions(
                options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);
        }
        dialog->SetTitle(L"Select the Animation Desk project folder");

        hr = dialog->Show(owner);
        if (SUCCEEDED(hr)) {
            IShellItem* item = nullptr;
            if (SUCCEEDED(dialog->GetResult(&item)) && item) {
                PWSTR path = nullptr;
                if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path)) && path) {
                    outPath = path;
                    CoTaskMemFree(path);
                    ok = true;
                }
                item->Release();
            }
        }
        dialog->Release();
    }

    if (shouldUninitialize) {
        CoUninitialize();
    }
    return ok;
}

static void DrawFilledRect(
    DRAWBOT_Suites& drawbotSuites,
    DRAWBOT_SurfaceRef surface_ref,
    DRAWBOT_SupplierRef supplier_ref,
    float left,
    float top,
    float width,
    float height,
    float red,
    float green,
    float blue,
    float alpha)
{
    DRAWBOT_ColorRGBA color;
    color.red = red;
    color.green = green;
    color.blue = blue;
    color.alpha = alpha;

    DRAWBOT_BrushRef brush_ref = NULL;
    DRAWBOT_PathRef path_ref = NULL;

    if (drawbotSuites.supplier_suiteP->NewBrush(supplier_ref, &color, &brush_ref) != PF_Err_NONE) return;
    if (drawbotSuites.supplier_suiteP->NewPath(supplier_ref, &path_ref) != PF_Err_NONE) {
        drawbotSuites.supplier_suiteP->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(brush_ref));
        return;
    }

    DRAWBOT_RectF32 rect;
    rect.left = left;
    rect.top = top;
    rect.width = width;
    rect.height = height;

    drawbotSuites.path_suiteP->AddRect(path_ref, &rect);
    drawbotSuites.surface_suiteP->FillPath(surface_ref, brush_ref, path_ref, kDRAWBOT_FillType_Default);

    drawbotSuites.supplier_suiteP->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(path_ref));
    drawbotSuites.supplier_suiteP->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(brush_ref));
}

static void DrawText(
    DRAWBOT_Suites& drawbotSuites,
    DRAWBOT_SurfaceRef surface_ref,
    DRAWBOT_SupplierRef supplier_ref,
    const wchar_t* text,
    float x,
    float y,
    float red,
    float green,
    float blue,
    float alpha,
    float fontScale = 0.0f)
{
    DRAWBOT_ColorRGBA color;
    color.red = red;
    color.green = green;
    color.blue = blue;
    color.alpha = alpha;

    DRAWBOT_BrushRef brush_ref = NULL;
    DRAWBOT_FontRef font_ref = NULL;
    float default_font_size = 0.0f;

    if (drawbotSuites.supplier_suiteP->GetDefaultFontSize(supplier_ref, &default_font_size) != PF_Err_NONE) return;
    float font_size = default_font_size;
    if (fontScale > 0.0f) {
        font_size = default_font_size * fontScale;
    }
    if (drawbotSuites.supplier_suiteP->NewDefaultFont(supplier_ref, font_size, &font_ref) != PF_Err_NONE) return;
    if (drawbotSuites.supplier_suiteP->NewBrush(supplier_ref, &color, &brush_ref) != PF_Err_NONE) {
        drawbotSuites.supplier_suiteP->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(font_ref));
        return;
    }

    DRAWBOT_UTF16Char unicode_string[512];
    CopyConvertStringLiteralIntoUTF16(text, unicode_string);

    DRAWBOT_PointF32 origin;
    origin.x = x;
    origin.y = y;

    drawbotSuites.surface_suiteP->DrawString(
        surface_ref,
        brush_ref,
        font_ref,
        &unicode_string[0],
        &origin,
        kDRAWBOT_TextAlignment_Default,
        kDRAWBOT_TextTruncation_None,
        0.0f);

    drawbotSuites.supplier_suiteP->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(brush_ref));
    drawbotSuites.supplier_suiteP->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(font_ref));
}

static PF_Err DrawEvent(
    PF_InData* in_data,
    PF_OutData* out_data,
    PF_ParamDef* params[],
    PF_LayerDef* output,
    PF_EventExtra* event_extra)
{
    PF_Err err = PF_Err_NONE;
    PF_Err err2 = PF_Err_NONE;

    DRAWBOT_DrawRef drawing_ref = NULL;
    DRAWBOT_SurfaceRef surface_ref = NULL;
    DRAWBOT_SupplierRef supplier_ref = NULL;
    DRAWBOT_Suites drawbotSuites;

    PF_EffectCustomUISuite1* effectCustomUISuiteP = NULL;

    ERR(AEFX_AcquireDrawbotSuites(in_data, out_data, &drawbotSuites));
    ERR(AEFX_AcquireSuite(
        in_data,
        out_data,
        kPFEffectCustomUISuite,
        kPFEffectCustomUISuiteVersion1,
        NULL,
        (void**)&effectCustomUISuiteP));

    if (!err && effectCustomUISuiteP) {
        ERR((*effectCustomUISuiteP->PF_GetDrawingReference)(event_extra->contextH, &drawing_ref));
        AEFX_ReleaseSuite(in_data, out_data, kPFEffectCustomUISuite, kPFEffectCustomUISuiteVersion1, NULL);
    }

    if (!err && drawing_ref) {
        ERR(drawbotSuites.drawbot_suiteP->GetSupplier(drawing_ref, &supplier_ref));
        ERR(drawbotSuites.drawbot_suiteP->GetSurface(drawing_ref, &surface_ref));
    }

    if (!err && surface_ref && supplier_ref && event_extra->effect_win.area == PF_EA_CONTROL) {
        float left = event_extra->effect_win.current_frame.left;
        float top = event_extra->effect_win.current_frame.top;
        float width = (float)(event_extra->effect_win.current_frame.right - event_extra->effect_win.current_frame.left);
        float height = (float)(event_extra->effect_win.current_frame.bottom - event_extra->effect_win.current_frame.top);

        // Background
        DrawFilledRect(drawbotSuites, surface_ref, supplier_ref, left, top, width, height, 0.11f, 0.12f, 0.15f, 1.0f);

        // Title
        DrawText(drawbotSuites, surface_ref, supplier_ref, L"Animation Desk", left + 14.0f, top + 20.0f, 0.91f, 0.92f, 0.94f, 1.0f);

        // Launch button
        DrawFilledRect(drawbotSuites, surface_ref, supplier_ref, left + 14.0f, top + 34.0f, 220.0f, 32.0f, 1.0f, 0.42f, 0.29f, 1.0f);
        DrawText(drawbotSuites, surface_ref, supplier_ref, L"Launch Animation Desk", left + 26.0f, top + 55.0f, 0.10f, 0.05f, 0.03f, 1.0f);

        // Project folder button
        DrawFilledRect(drawbotSuites, surface_ref, supplier_ref, left + 14.0f, top + 72.0f, 220.0f, 28.0f, 0.20f, 0.22f, 0.27f, 1.0f);
        DrawText(drawbotSuites, surface_ref, supplier_ref, L"Project Folder...", left + 26.0f, top + 91.0f, 0.85f, 0.87f, 0.91f, 1.0f);

        // New project button (fresh folder + comp preview request)
        DrawFilledRect(drawbotSuites, surface_ref, supplier_ref, left + 14.0f, top + 106.0f, 220.0f, 28.0f, 0.20f, 0.22f, 0.27f, 1.0f);
        DrawText(drawbotSuites, surface_ref, supplier_ref, L"New Project", left + 26.0f, top + 125.0f, 0.85f, 0.87f, 0.91f, 1.0f);

        // Project path: folder name first, full location below
        std::wstring projectDir = AD_GetProjectDirW(in_data);
        std::wstring leaf = projectDir;
        std::wstring parent;
        size_t sep = projectDir.find_last_of(L"\\/");
        if (sep != std::wstring::npos && sep + 1 < projectDir.size()) {
            leaf = projectDir.substr(sep + 1);
            parent = projectDir.substr(0, sep);
        }

        std::wstring status = L"Project: " + leaf;
        if (status.size() > 60) {
            status = L"Project: " + leaf.substr(0, 52) + L"...";
        }
        DrawText(drawbotSuites, surface_ref, supplier_ref, status.c_str(), left + 14.0f, top + 150.0f, 0.85f, 0.87f, 0.91f, 1.0f);

        if (!parent.empty()) {
            std::wstring parentLine = L"in " + parent;
            if (parentLine.size() > 68) {
                parentLine = parentLine.substr(0, 65) + L"...";
            }
            DrawText(drawbotSuites, surface_ref, supplier_ref, parentLine.c_str(), left + 14.0f, top + 168.0f, 0.50f, 0.53f, 0.60f, 1.0f, 0.86f);
        }
    }

    ERR2(AEFX_ReleaseDrawbotSuites(in_data, out_data));

    if (!err) {
        event_extra->evt_out_flags = PF_EO_HANDLED_EVENT;
    }

    return err;
}

static PF_Err DoClick(
    PF_InData* in_data,
    PF_OutData* out_data,
    PF_ParamDef* params[],
    PF_LayerDef* output,
    PF_EventExtra* event_extra)
{
    PF_Err err = PF_Err_NONE;

    if (event_extra->effect_win.area == PF_EA_CONTROL) {
        PF_Point mouse_down = event_extra->u.do_click.screen_point;

        // Button: left + 14, top + 34, 220 x 32
        if (mouse_down.h >= 14 && mouse_down.h <= 234 &&
            mouse_down.v >= 34 && mouse_down.v <= 66) {
            std::wstring appPath = GetCompanionAppPath();
            AD_PrepareProjectForLaunch(in_data);
            std::wstring projectDir = AD_GetProjectDirW(in_data);
            std::wstring manifestPath = GetManifestPathW(in_data);
            std::wstring quotedProject = L"\"" + projectDir + L"\"";
            std::wstring quotedManifest = L"\"" + manifestPath + L"\"";

            if (!appPath.empty() && GetFileAttributesW(appPath.c_str()) != INVALID_FILE_ATTRIBUTES) {
                ShellExecuteW(NULL, L"open", appPath.c_str(), quotedProject.c_str(), NULL, SW_SHOWNORMAL);
            } else {
                ShellExecuteW(NULL, L"open", L"notepad.exe", quotedManifest.c_str(), NULL, SW_SHOWNORMAL);
            }
            out_data->out_flags |= PF_OutFlag_REFRESH_UI;
        }

        // Project folder: left + 14, top + 72, 220 x 28
        if (mouse_down.h >= 14 && mouse_down.h <= 234 &&
            mouse_down.v >= 72 && mouse_down.v <= 100) {
            std::wstring chosen;
            if (PickProjectFolder((HWND)GetActiveWindow(), chosen)) {
                if (AD_SetProjectDir(in_data, chosen)) {
                    out_data->out_flags |= PF_OutFlag_FORCE_RERENDER | PF_OutFlag_REFRESH_UI;
                } else {
                    PF_STRCPY(out_data->return_msg, "Could not store the project folder.");
                    out_data->out_flags |= PF_OutFlag_DISPLAY_ERROR_MESSAGE;
                }
            }
        }

        // New project: left + 14, top + 106, 220 x 28
        if (mouse_down.h >= 14 && mouse_down.h <= 234 &&
            mouse_down.v >= 106 && mouse_down.v <= 134) {
            if (AD_NewProject(in_data)) {
                out_data->out_flags |= PF_OutFlag_FORCE_RERENDER | PF_OutFlag_REFRESH_UI;
            } else {
                PF_STRCPY(out_data->return_msg, "Could not create a new project folder.");
                out_data->out_flags |= PF_OutFlag_DISPLAY_ERROR_MESSAGE;
            }
        }
    }

    if (!err) {
        event_extra->evt_out_flags = PF_EO_HANDLED_EVENT;
    }

    return err;
}

static PF_Err ChangeCursor(
    PF_InData* in_data,
    PF_OutData* out_data,
    PF_ParamDef* params[],
    PF_LayerDef* output,
    PF_EventExtra* event_extra)
{
    event_extra->u.adjust_cursor.set_cursor = PF_Cursor_CROSSHAIRS;
    return PF_Err_NONE;
}

PF_Err HandleEvent(
    PF_InData* in_data,
    PF_OutData* out_data,
    PF_ParamDef* params[],
    PF_LayerDef* output,
    PF_EventExtra* extra)
{
    PF_Err err = PF_Err_NONE;

    switch (extra->e_type) {
        case PF_Event_DO_CLICK:
            err = DoClick(in_data, out_data, params, output, extra);
            break;

        case PF_Event_DRAW:
            err = DrawEvent(in_data, out_data, params, output, extra);
            break;

        case PF_Event_ADJUST_CURSOR:
            err = ChangeCursor(in_data, out_data, params, output, extra);
            break;

        default:
            break;
    }

    return err;
}
