#pragma once
#ifndef ANIMATION_DESK_H
#define ANIMATION_DESK_H

#include <string>

#ifndef NOMINMAX
#define NOMINMAX
#endif

#include "AEConfig.h"
#include "entry.h"
#include "AE_Effect.h"
#include "AE_EffectCB.h"
#include "AE_EffectCBSuites.h"
#include "AE_EffectUI.h"
#include "AE_AdvEffectSuites.h"
#include "AE_EffectSuitesHelper.h"
#include "AE_Macros.h"
#include "Param_Utils.h"
#include "String_Utils.h"
#include "AEGP_SuiteHandler.h"
#include "AEFX_SuiteHelper.h"

#ifdef AE_OS_WIN
#include <windows.h>
#include <shellapi.h>
#endif

#include "AnimationDesk_Strings.h"

#define AD_MAJOR_VERSION 1
#define AD_MINOR_VERSION 0
#define AD_BUG_VERSION 0
#define AD_STAGE_VERSION PF_Stage_DEVELOP
#define AD_BUILD_VERSION 1

#define AD_UI_WIDTH 420
#define AD_UI_HEIGHT 190

#define AD_SEQ_MAGIC 0x41445331

struct AD_SequenceData {
    unsigned int magic;
    char projectDir[MAX_PATH * 4];
};

std::string AD_GetProjectDir(PF_InData* in_data);
std::wstring AD_GetProjectDirW(PF_InData* in_data);
bool AD_SetProjectDir(PF_InData* in_data, const std::wstring& path);
bool AD_NewProject(PF_InData* in_data);
std::string AD_PrepareProjectForLaunch(PF_InData* in_data);

#define AD_EFFECT_NAME "Animation Desk"
#define AD_MATCH_NAME "ADBE AnimationDesk"
#define AD_CATEGORY "Animation Desk"

enum {
    AD_INPUT = 0,
    AD_ENABLE,
    AD_OPACITY,
    AD_UI,
    AD_RELOAD,
    AD_ADVANCED_START,
    AD_REFRESH_TOKEN,
    AD_ADVANCED_END,
    AD_NUM_PARAMS
};

enum {
    AD_ENABLE_DISK_ID = 1,
    AD_OPACITY_DISK_ID,
    AD_UI_DISK_ID,
    AD_RELOAD_DISK_ID,
    AD_ADVANCED_START_DISK_ID,
    AD_REFRESH_TOKEN_DISK_ID,
    AD_ADVANCED_END_DISK_ID
};

extern "C" {
    DllExport
    PF_Err
    EffectMain(
        PF_Cmd          cmd,
        PF_InData       *in_data,
        PF_OutData      *out_data,
        PF_ParamDef     *params[],
        PF_LayerDef     *output,
        void            *extra);
}

PF_Err
HandleEvent(
    PF_InData       *in_data,
    PF_OutData      *out_data,
    PF_ParamDef     *params[],
    PF_LayerDef     *output,
    PF_EventExtra   *extra);

#endif // ANIMATION_DESK_H
