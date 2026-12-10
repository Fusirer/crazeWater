const { loadTables } = require('./config');
const { tables } = loadTables();
const names = Object.keys(tables).sort();
console.log('TABLE COUNT', names.length);
const kw = /arena|guild|league|boss|season|antique|museum|equip|badge|pet|beast|cargo|ship|radar|shop|auction|trade|rank|fleet|pirate|resfield|chip|limit|supply|counter|ultra|frame|skin|channel|churn|ticket|week|passstage|achiev|month|appoint|forge|breed/i;
console.log(names.filter(n => kw.test(n)).join('\n'));
