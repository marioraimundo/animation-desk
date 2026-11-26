#include "AnimationDesk.h"

typedef struct {
    A_u_long    index;
    A_char      str[256];
} TableString;

TableString g_strs[StrID_NUMTYPES] = {
    StrID_NONE,                 "",
    StrID_Name,                 "Animation Desk",
    StrID_Description,          "Animation Desk — render Animation Desk drawings onto a layer.\rPrototype effect for the Mocha-like workflow.",
    StrID_Enable_Param_Name,    "Enable Animation Desk",
    StrID_Opacity_Param_Name,   "Opacity",
    StrID_UI_Param_Name,        "Animation Desk",
    StrID_Launch_Button,        "Launch Animation Desk",
    StrID_Reload_Param_Name,    "Reload Project",
    StrID_AutoRefresh_Param_Name, "Auto-refresh",
    StrID_RefreshToken_Param_Name, "Refresh Token (internal)",
    StrID_Advanced_Group_Name,  "Advanced (bridge)",
    StrID_Choose_Project,       "Project Folder...",
    StrID_Status_Ready,         "Ready.",
    StrID_Status_Project,       "Project: %s"
};

char *GetStringPtr(int strNum)
{
    return g_strs[strNum].str;
}
