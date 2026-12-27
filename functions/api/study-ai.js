// Staff authentication and MFA are enforced by api/_middleware.
import {studyAi} from '../../server/study-ai.js'
export const onRequest=context=>studyAi(context,true)
