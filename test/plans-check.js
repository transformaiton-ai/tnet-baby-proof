// Real-machine check of the AI bridge: finds each plan's tool and runs a tiny prompt.
// In CI nobody is signed in, so each should fail with the friendly "not signed in" style message, not a crash.
const ai = require('../src/main/ai');
(async () => {
  let bad = 0;
  for (const plan of Object.keys(ai.PLANS)) {
    const bin = ai.findBin(plan);
    if (!bin) { console.log(`${plan}: tool not found`); continue; }
    try { const r = await ai.test(plan); console.log(`${plan}: answered OK (${r.seconds}s) via ${bin}`); }
    catch (e) {
      const friendly = /not signed in|usage limit|stopped with an error/.test(e.message);
      console.log(`${plan}: ${friendly ? 'friendly error' : 'UNEXPECTED'}: ${e.message.slice(0, 300)} (via ${bin})`);
      if (!friendly) bad++;
    }
  }
  process.exit(bad ? 1 : 0);
})();
