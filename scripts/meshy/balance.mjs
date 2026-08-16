/** Print remaining Meshy credits and total spend recorded in the ledger. */
import { balance, readLedger } from './api.mjs';

const b = await balance();
const ledger = readLedger();
const spent = ledger.reduce((sum, e) => sum + (e.creditsSpent ?? 0), 0);
console.log(`balance: ${b} credits`);
console.log(`ledger:  ${ledger.length} tasks, ${spent} credits spent`);
