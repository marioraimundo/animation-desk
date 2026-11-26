#include "AEConfig.h"
#include "AE_EffectVers.h"

#ifndef AE_OS_WIN
    #include "AE_General.r"
#endif

resource 'PiPL' (16000) {
    {   /* array properties: 12 elements */
        /* [1] */
        Kind {
            AEEffect
        },
        /* [2] */
        Name {
            "Animation Desk"
        },
        /* [3] */
        Category {
            "Animation Desk"
        },
#ifdef AE_OS_WIN
    #ifdef AE_PROC_INTELx64
        CodeWin64X86 {"EffectMain"},
    #endif
#else
    #ifdef AE_OS_MAC
        CodeMacIntel64 {"EffectMain"},
        CodeMacARM64 {"EffectMain"},
    #endif
#endif

        /* [6] */
        AE_PiPL_Version {
            2,
            0
        },
        /* [7] */
        AE_Effect_Spec_Version {
            PF_PLUG_IN_VERSION,
            PF_PLUG_IN_SUBVERS
        },
        /* [8] */
        AE_Effect_Version {
            524289  /* 1.0 */
        },
        /* [9] */
        AE_Effect_Info_Flags {
            3
        },
        /* [10] */
        AE_Effect_Global_OutFlags {
            33588292  /* + PF_OutFlag_NON_PARAM_VARY (1 << 2) */
        },
        /* [11] */
        AE_Effect_Global_OutFlags_2 {
            411041800  /* 1<<27 threaded + 1<<28 mutable render sequence data + 1<<23 get flattened + 1<<3 group start collapsed */
        },
        /* [12] */
        AE_Effect_Match_Name {
            "ADBE AnimationDesk"
        },
        AE_Reserved_Info {
            0
        }
    }
};
