export function wallFronts(options: {
  time:number; contacts: {x:number;z:number;at:number}[]; releases:number[]; warningAt:number;
  wallZ:number;edgeZ:number;minX:number;maxX:number;incomingSpeed?:number;frontSpeed?:number;headDiameter?:number
},place:(id:string,pose:{x:number;y:number;z:number;yaw:number;sx:number;sy:number;sz:number})=>void):void
