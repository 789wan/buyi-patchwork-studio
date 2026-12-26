import { util } from 'fabric/es'
import type { Contour } from './paths'

interface Point { x:number; y:number }
type Locate = (distance:number)=>Point
const cache=new WeakMap<SVGPathElement,{source:string;length:number;locate:Locate}>()
const midpoint=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)

/** A derived arc-length table; the editable SVG and its native total length remain unchanged. */
export function sampledContour({path,length}:Contour):Locate {
 const source=path.getAttribute('d')??'',previous=cache.get(path)
 if(previous?.source===source&&previous.length===length)return previous.locate
 const points:Point[]=[],lengths:number[]=[]
 let current:Point={x:0,y:0},start=current,total=0
 const append=(p:Point)=>{if(points.length)total+=distance(points[points.length-1],p);points.push(p);lengths.push(total);current=p}
 const flat=(a:Point,b:Point,c:Point,d:Point)=>{
  const chord=distance(a,d),polygon=distance(a,b)+distance(b,c)+distance(c,d)
  const cross=(p:Point)=>chord?Math.abs((p.x-a.x)*(d.y-a.y)-(p.y-a.y)*(d.x-a.x))/chord:distance(a,p)
  return polygon-chord<=.0075&&Math.max(cross(b),cross(c))<=.0075
 }
 const cubic=(a:Point,b:Point,c:Point,d:Point,depth:number)=>{
  if(depth>=18||flat(a,b,c,d)){append(d);return}
  const ab=midpoint(a,b),bc=midpoint(b,c),cd=midpoint(c,d),abc=midpoint(ab,bc),bcd=midpoint(bc,cd),middle=midpoint(abc,bcd)
  cubic(a,ab,abc,middle,depth+1);cubic(middle,bcd,cd,d,depth+1)
 }
 let supported=true
 for(const command of util.makePathSimpler(util.parsePath(source))){
  switch(command[0]){
   case 'M':current={x:command[1],y:command[2]};start=current;append(current);break
   case 'L':append({x:command[1],y:command[2]});break
   case 'C':cubic(current,{x:command[1],y:command[2]},{x:command[3],y:command[4]},{x:command[5],y:command[6]},0);break
   case 'Q':{const b={x:command[1],y:command[2]},d={x:command[3],y:command[4]},a=current;cubic(a,{x:a.x+(b.x-a.x)*2/3,y:a.y+(b.y-a.y)*2/3},{x:d.x+(b.x-d.x)*2/3,y:d.y+(b.y-d.y)*2/3},d,0);break}
   case 'Z':append(start);break
   default:supported=false
  }
 }
 const locate:Locate=!supported||!points.length||total<=0||!(length>0)?d=>path.getPointAtLength(d):d=>{
  const target=Math.max(0,Math.min(length,d))*total/length
  let low=0,high=points.length-1
  while(low+1<high){const middle=(low+high)>>1;if(lengths[middle]<target)low=middle;else high=middle}
  const a=points[low],b=points[high],span=lengths[high]-lengths[low],t=span>0?(target-lengths[low])/span:0
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
 }
 cache.set(path,{source,length,locate});return locate
}
