'use strict';
// Prices and names marked provisional are intentionally data, not hard-coded UI.
const TRADE_EXCHANGE = (() => {
  const land = Object.freeze({survey_map:'測量図',land_deed:'土地の権利書',development_permit:'開発許可証'});
  const housing = Object.freeze({smart_core:'スマート制御コア',eco_module:'環境制御モジュール',structure_unit:'先進構造ユニット'});
  const parkName = 'グリーンメダル';
  const landLevel = 15;
  const pick = (list, rng) => list[Math.floor(rng()*list.length)];
  const isBasic = k => Object.hasOwn(PRODUCTION_ITEMS,k) && PRODUCTION_ITEMS[k].facility==='factory';
  const isCrafted = k => Object.hasOwn(PRODUCTION_RECIPES,k);
  const count = n => Number.isSafeInteger(n) && n>=0 ? n : 0;
  const wallet = (names, source) => Object.fromEntries(Object.keys(names).map(k=>[k,count(source?.[k])]));
  const validOrder = order => order && isBasic(order.basic) && isCrafted(order.craftedA) &&
    isCrafted(order.craftedB) && order.craftedA!==order.craftedB;
  function clean(saved) {
    const checked = order => validOrder(order) ? {basic:order.basic,craftedA:order.craftedA,craftedB:order.craftedB} : null;
    return {land:wallet(land,saved?.land),park:count(saved?.park),
      landOrder:checked(saved?.landOrder),housingOrder:checked(saved?.housingOrder)};
  }
  function draw(level,rng=Math.random) {
    const eligible=Object.keys(PRODUCTION_ITEMS).filter(k=>PRODUCTION_ITEMS[k].level<=level);
    const basics=eligible.filter(isBasic), crafted=eligible.filter(isCrafted);
    if(!basics.length||crafted.length<2)return null;
    const craftedA=pick(crafted,rng);
    return {basic:pick(basics,rng),craftedA,craftedB:pick(crafted.filter(k=>k!==craftedA),rng)};
  }
  const cost = o => validOrder(o)?{[o.basic]:3,[o.craftedA]:1,[o.craftedB]:1}:null;
  function housingCost(order) {
    if(!validOrder(order))return null;
    const inputs={[order.basic]:4,[order.craftedA]:2,[order.craftedB]:1};
    inputs.electronic_parts=(inputs.electronic_parts??0)+2;
    return inputs;
  }
  const craftSteps=new Map();
  function effort(k) {
    if(isBasic(k))return 1;
    if(!isCrafted(k))return 0;
    if(!craftSteps.has(k)){
      const {cost,amount}=PRODUCTION_RECIPES[k];
      const total=Object.entries(cost).reduce((sum,[id,n])=>sum+effort(id)*n,0);
      craftSteps.set(k,(total+1)/amount);
    }
    return craftSteps.get(k);
  }
  const parkValue=k=>isCrafted(k)?Math.max(1,Math.floor(effort(k)/3)):null;
  return {land,housing,parkName,landLevel,isCrafted,clean,draw,cost,housingCost,parkValue};
})();
