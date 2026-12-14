// The background thread of the regex tester (see _shared/worker-call.mjs).
import { serve } from '../_shared/worker-call.mjs';
import { regexJob } from './logic.mjs';
serve(async msg => regexJob(msg));
