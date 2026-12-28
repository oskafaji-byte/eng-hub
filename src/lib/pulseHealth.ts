export function threshold(value:number,max:number){
 return [95,85,70].find(level=>max>0&&value*100>=max*level)??0
}
export function quizResult(opened:boolean,answered:boolean,ended:boolean){
 if(!opened)return
 return answered?'finishedQuiz':ended?'expiredQuiz':undefined
}
export function failure(status:number){
 return status===404||status===410?'missingFile':status===0&&typeof navigator!=='undefined'&&navigator.onLine===false?'offlineFail':'downloadFail'
}
export function operationScore(count:number,failed:number,slow:number){
 if(count<20||![count,failed,slow].every(Number.isSafeInteger)||failed<0||slow<0||failed>count||slow>count)return null
 return Math.round(100-70*failed/count-30*slow/count)
}
export function openingSpike(current:number,previous:number){
 return previous>=20&&current>=2*previous
}
