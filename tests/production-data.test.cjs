const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../production-data.js'), 'utf8');
const { stores, items, recipes } = vm.runInNewContext(source +
  '\n({stores:PRODUCTION_STORES,items:PRODUCTION_ITEMS,recipes:PRODUCTION_RECIPES})');
const plain = x => JSON.parse(JSON.stringify(x));

assert.equal(stores.length, 9);
assert.equal(Object.keys(items).length, 62);
assert.equal(Object.keys(recipes).length, 51);
assert.deepEqual(plain(Object.fromEntries(stores.map(s => [s.id, s.unlockLevel]))), {
  workshop: 2, hardware_store: 4, farm_shop: 8, furniture_store: 10,
  garden_store: 14, donut_shop: 18, apparel_store: 19, fast_food_store: 25, electronics_store: 29,
});
assert.equal(Object.values(items).filter(m => m.facility === 'factory').length, 11);
assert.equal(items.stone, undefined);
assert.equal(items.chemicals.name, '化学物質');
assert.deepEqual(plain(recipes.nail.cost), { iron: 2 });
assert.deepEqual(plain(recipes.adhesive.cost), { plastic: 1, chemicals: 2 });
assert.deepEqual(plain(recipes.burger.cost), { meat: 1, bread_roll: 1, barbecue_grill: 1 });
assert.deepEqual(plain(recipes.popcorn.cost), { seed: 3, barbecue_grill: 1, seasoning: 1 });
assert.deepEqual(plain(recipes.microwave.cost), { plastic: 1, glass: 2, electronic_parts: 3 });

const gates = new Map([['factory', 1], ...stores.map(s => [s.id, s.unlockLevel])]);
const visited = new Set();
const visiting = new Set();
function check(id) {
  const m = items[id], recipe = recipes[id];
  assert.ok(m, 'Unknown item: ' + id);
  assert.ok(gates.has(m.facility) && m.level >= gates.get(m.facility), id);
  if (visited.has(id)) return;
  assert.ok(!visiting.has(id), 'Cyclic recipe: ' + id);
  visiting.add(id);
  if (m.facility === 'factory') assert.equal(recipe, undefined);
  else {
    assert.ok(recipe && Object.keys(recipe.cost).length && Number.isInteger(recipe.amount) && recipe.amount > 0, id);
    for (const [ingredient, n] of Object.entries(recipe.cost)) {
      assert.ok(Number.isInteger(n) && n > 0, ingredient);
      assert.ok(items[ingredient] && items[ingredient].level <= m.level, id + ' -> ' + ingredient);
      check(ingredient);
    }
  }
  visiting.delete(id);
  visited.add(id);
}
Object.keys(items).forEach(check);
for (const s of stores) {
  const first = Math.min(...Object.values(items).filter(m => m.facility === s.id).map(m => m.level));
  assert.equal(first, s.unlockLevel, s.name + ' must have a product at opening');
}
console.log('Production data: 9 shops, 62 items, 51 acyclic recipes, all ingredient gates valid.');
