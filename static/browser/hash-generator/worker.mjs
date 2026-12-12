// The background thread of the hash generator (see _shared/worker-call.mjs).
import { serve } from '../_shared/worker-call.mjs';
import { hashAll } from './work.mjs';
serve(hashAll);
