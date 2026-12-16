const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const game = read('game.js');
const pricing = game.slice(game.indexOf('function basicTradePrice'), game.indexOf('function activeTradeCenter'));
const { items, recipes, price } = vm.runInNewContext(read('production-data.js') + '\nconst RECIPES=PRODUCTION_RECIPES;\n' + pricing +
  '\n({items:PRODUCTION_ITEMS,recipes:PRODUCTION_RECIPES,price:tradeUnitPrice})');
assert.equal(price('iron', 'buy'), 4);
assert.equal(price('iron', 'sell'), 1);
assert.equal(price('nail', 'sell'), 2);
assert.equal(price('nail', 'buy'), null);
assert.equal(price('stone', 'sell'), null);
assert.equal(price('constructor', 'buy'), null);
function replacementCost(id) {
  if (items[id].facility === 'factory') return price(id, 'buy');
  const { cost, amount } = recipes[id];
  return Object.entries(cost).reduce((sum, [k, n]) => sum + n * replacementCost(k), 0) / amount;
}
for (const id of Object.keys(items)) {
  const sell = price(id, 'sell');
  assert.ok(Number.isSafeInteger(sell) && sell > 0, id);
  assert.ok(sell < replacementCost(id), id + ': buying the ingredients and selling the output must not yield profit');
  assert.equal(price(id, 'buy') !== null, items[id].facility === 'factory', id);
}
console.log('Trade pricing: every eligible product is priced; basic-only buying; no buy/craft/sell profit loop.');
