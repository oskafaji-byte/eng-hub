// Shared interaction math only. Each character owns its history and rendering.
export function hit(x:number,y:number,feet=true) {
  if(y<.25)return 'head';
  if(feet && y>.82)return 'feet';
  if(x<.24||x>.76)return 'arms';
  if(y<.54)return y>.40&&(x<.38||x>.62)?'cheeks':'eyes';
  return 'belly';
}
export function interactions(){
  let previous=-Infinity, hits=0;
  return {
    poke(now=performance.now()){
      hits=now-previous<2200?hits+1:1;
      previous=now;
      if(hits>=5){hits=0;return 'dodge'}
      return hits>=3?'dizzy':'touch';
    },
    drag(distance:number,elapsed:number){
      return distance>140 && distance/Math.max(1,elapsed)>.85?'dizzy':'drag';
    }
  };
}
export function drawIndex(length:number,used:number[],random=Math.random){
  if(length<2)return 0;
  const last=used.at(-1);
  if(used.length>=length) used.length=0;
  const choices=Array.from({length},(_,i)=>i).filter(i=>i!==last&&!used.includes(i));
  const choice=choices[Math.floor(random()*choices.length)];
  used.push(choice);
  return choice;
}
export function picker(){
  const decks=new Map<string,number[]>();
  return (lines:string[])=>{
    const key=lines.join('\n');
    const used=decks.get(key)??[];
    decks.set(key,used);
    return lines[drawIndex(lines.length,used)];
  };
}

export function companionMode(quiet:boolean,exam:boolean,hour:number){
 return quiet?'quiet':exam?'exam':hour>=22||hour<6?'night':hour<12?'morning':'day';
}
export function allowMotion(quiet:boolean,exam:boolean,reduced:boolean){
 return !quiet && !exam && !reduced;
}
