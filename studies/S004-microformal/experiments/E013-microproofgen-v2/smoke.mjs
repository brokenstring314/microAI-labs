import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
import {kernelSmoke} from "../../../../src/microproofgen-v2/kernel-smoke.mjs";
import {explore,goalPairs,discoverHilbert,searchSmoke} from "../../../../src/microproofgen-v2/search.mjs";
const kernel=kernelSmoke(systems,compile),search=searchSmoke(systems,compile,explore,goalPairs,discoverHilbert);
console.log(JSON.stringify({kernel:kernel.summary,search:search.summary},null,2));
