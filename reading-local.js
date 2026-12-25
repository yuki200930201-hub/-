// Small on-device neural language model for constrained English generation.
// The training text is solely the game's own reading lessons, never player data.
'use strict';
(function(root){
const words=text=>text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?|[.!?,;]/g)||[];
async function train(banks){
  // Predict the next token from the grade and the two preceding tokens.
  // Use a fixed initialization so a lesson pack always gives the same model.
  let seed=1781;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const ids=new Map(),width=16;
  const vector=()=>Float32Array.from({length:width},()=>random()-.5);
  const previous=[],older=[],output=[],grades=banks.map(vector);
  function id(word){
    if(!ids.has(word)){
      ids.set(word,ids.size);
      previous.push(vector());older.push(vector());output.push(vector());
    }
    return ids.get(word);
  }
  id('.');
  const examples=[];
  for(const [grade,bank] of banks.entries()){
    for(const [,answer,,body] of bank){
      let a=0,b=0;
      for(const word of words(body.replace('___',answer))){
        const target=id(word);
        examples.push([grade,a,b,target]);
        a=b;b=target;
      }
    }
  }
  if(!examples.length)throw Error('No English reading lessons');
  const hidden=new Float32Array(width),gradient=new Float32Array(width);
  function encode(g,a,b){
    for(let j=0;j<width;j++){
      hidden[j]=Math.tanh(grades[g][j]+(older[a]?.[j]??0)+(previous[b]?.[j]??0));
    }
  }
  function score(token){
    const weights=output[token];
    let logit=0;
    for(let j=0;j<width;j++)logit+=weights[j]*hidden[j];
    return logit;
  }
  // Negative sampling keeps training linear in the number of words.
  for(let pass=0;pass<8;pass++){
    // Leave time for painting the progress message and handling touch events.
    await new Promise(resolve=>setTimeout(resolve,0));
    const rate=.055/(1+pass*.14);
    for(let i=examples.length-1;i>=0;i--){
      const k=Math.floor(random()*(i+1)),row=examples[k];
      examples[k]=examples[i];examples[i]=row;
      const [g,a,b,target]=row;
      encode(g,a,b);gradient.fill(0);
      for(let n=0;n<5;n++){
        const token=n?examples[Math.floor(random()*examples.length)][3]:target;
        if(n&&token===target)continue;
        const error=rate*((n?0:1)-1/(1+Math.exp(-score(token))));
        const weights=output[token];
        for(let j=0;j<width;j++){
          gradient[j]+=error*weights[j];
          weights[j]+=error*hidden[j];
        }
      }
      for(let j=0;j<width;j++){
        const update=gradient[j]*(1-hidden[j]*hidden[j]);
        previous[b][j]+=update;older[a][j]+=update;grades[g][j]+=update*.3;
      }
    }
  }
  // Generate along the allowed word prefixes. Fixed facts, agreement and
  // mutually exclusive alternatives are enforced by the lesson grammar.
  function decode(grade,context,options,random=Math.random){
    let [a,b]=[0,0,...words(context).slice(-2).map(w=>ids.get(w))].slice(-2);
    let paths=options.map((s,i)=>({tokens:words(s),i}));
    for(let pos=0;paths.length>1;pos++){
      const branches=new Map();
      for(const path of paths){
        const token=path.tokens[pos];
        if(!branches.has(token))branches.set(token,[]);
        branches.get(token).push(path);
      }
      encode(grade,a,b);
      let winner,best=-Infinity;
      for(const [token,pathsHere] of branches){
        const word=ids.get(token);
        const logit=word===undefined?-1.4:score(word);
        // Gumbel sampling; account for multiple paths sharing a prefix.
        const value=Math.log(pathsHere.length)+Math.max(-2.5,Math.min(2.5,logit))*.65-
          Math.log(-Math.log(Math.max(1e-12,random())));
        if(value>best){winner=token;best=value;}
      }
      paths=branches.get(winner);
      if(winner===undefined)break;
      a=b;b=ids.get(winner);
    }
    return paths[0].i;
  }
  return decode;
}
root.TownReadingModel={train};
})(globalThis);
