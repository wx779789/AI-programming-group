import type {Face} from './poses'

export const expressions:Record<string,{label:string;face:Partial<Face>;tilt?:number}> = {
 smile:{label:'自然微笑',face:{smile:.78,jaw:0,brow:[.48,.53]}},
 curious:{label:'好奇歪头',face:{smile:.30,jaw:.29,brow:[.67,1.05],wide:.47},tilt:8},
 pout:{label:'嘟嘴',face:{pucker:.92,puff:.20,smile:.15,jaw:.19}},
 puff:{label:'鼓腮',face:{puff:1,pucker:.20,jaw:.02,smile:.20,brow:[.22,.28]}},
 tongue:{label:'俏皮歪头',face:{jaw:.95,smile:.40,tongue:.91,tongueSide:1,wide:.45,gaze:[.17,.73]},tilt:-5},
 wink:{label:'单眼眨眼',face:{wink:1,smile:.82,jaw:0},tilt:4},
 laugh:{label:'开心弯眼笑',face:{smile:1,jaw:.85,brow:[.82,.80],wide:-.65}},
 grumpy:{label:'假装生气',face:{brow:[-.34,-.22],smile:.03,jaw:.04,puff:.45,wide:-.21}},
 shy:{label:'害羞',face:{brow:[.41,.62],blush:1,jaw:.06,smile:.74,gaze:[.52,-.48]},tilt:-5},
 yawn:{label:'犯困',face:{jaw:.97,round:.92,smile:.12,wide:-.78,brow:[.18,.23]},tilt:-3},
 surprise:{label:'惊讶',face:{jaw:1,round:1,smile:.08,wide:1,brow:[1.28,1.31]}},
 focus:{label:'专注',face:{jaw:.07,smile:.30,brow:[.21,.30],wide:-.23,gaze:[0,-.45]}},
}
export function blendExpression(base:Face,name:string,amount:number):Face{
 const preset=expressions[name]?.face
 if(!preset)return base
 const out={...base}
 const mix=(a:number,b:number)=>a+(b-a)*amount
 for(const [key,value] of Object.entries(preset) as [keyof Face,number|[number,number]][]){
  if(Array.isArray(value)){
   const pair=out[key as 'brow'|'gaze']
   out[key as 'brow'|'gaze']=[mix(pair[0],value[0]),mix(pair[1],value[1])]
  }else{
   const parameter=key as Exclude<keyof Face,'brow'|'gaze'>
   out[parameter]=mix(out[parameter]??0,value)
  }
 }
 return out
}
