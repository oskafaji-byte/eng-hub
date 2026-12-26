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