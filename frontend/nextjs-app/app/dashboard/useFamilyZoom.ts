import {useCallback,useEffect,useLayoutEffect,useRef,type RefObject} from 'react';
import {pointerZoom} from '../lib/family-explorer';

type TreeGeometry = {
 positions: ReadonlyMap<number,{x:number;y:number}>;
 nodeWidth:number;
 nodeHeight:number;
};

// Measure the rendered canvas so centering, borders and pending wheel events
// don't move the point under the cursor when the next scale is committed.
export function useFamilyZoom(viewport:RefObject<HTMLDivElement|null>,layout:TreeGeometry,
 focus:number,zoom:number,setZoom:(value:number)=>void,minZoom:number,maxZoom:number,focusRatio:number){
 const zoomValue=useRef(zoom);
 const renderedZoom=useRef(zoom);
 const canvas=useRef<HTMLDivElement>(null);
 const zoomAnchor=useRef<{x:number;y:number;sceneX:number;sceneY:number}|null>(null);
 useLayoutEffect(()=>{
  zoomValue.current=zoom;
  renderedZoom.current=zoom;
  const el=viewport.current;
  const anchor=zoomAnchor.current;
  zoomAnchor.current=null;
  if(el&&canvas.current&&anchor){
   const view=el.getBoundingClientRect(),scene=canvas.current.getBoundingClientRect();
   el.scrollTo({
    ...pointerZoom(zoom,anchor,{left:el.scrollLeft+scene.left-view.left,top:el.scrollTop+scene.top-view.top}),
    behavior:'instant',
   });
   return;
  }
  const frame=requestAnimationFrame(()=>{
   const el=viewport.current,point=layout.positions.get(focus);
   if(el&&point)el.scrollTo({left:Math.max(0,(point.x+layout.nodeWidth/2)*zoom-el.clientWidth/2),top:Math.max(0,(point.y+layout.nodeHeight/2)*zoom-el.clientHeight*focusRatio),behavior:'auto'});
  });
  return()=>cancelAnimationFrame(frame);
 },[layout,focus,zoom,focusRatio,viewport]);
 const zoomAt=useCallback((next:number,pointer?:{x:number;y:number})=>{
  const el=viewport.current;
  if(!el||!canvas.current)return;
  const old=zoomValue.current,value=Math.max(minZoom,Math.min(maxZoom,next));
  if(old===value)return;
  const view=el.getBoundingClientRect(),scene=canvas.current.getBoundingClientRect();
  const x=pointer?.x??el.clientLeft+el.clientWidth/2,y=pointer?.y??el.clientTop+el.clientHeight/2;
  zoomAnchor.current=value===renderedZoom.current?null:{
   x,y,sceneX:(x+view.left-scene.left)/renderedZoom.current,sceneY:(y+view.top-scene.top)/renderedZoom.current,
  };
  zoomValue.current=value;
  setZoom(value);
 },[viewport,minZoom,maxZoom,setZoom]);
 useEffect(()=>{
  const el=viewport.current;
  if(!el)return;
  const onWheel=(event:WheelEvent)=>{
   if(!event.ctrlKey&&!event.metaKey)return;
   if(event.target instanceof Element&&event.target.closest('input,select,textarea'))return;
   event.preventDefault();
   const bounds=el.getBoundingClientRect();
   const unit=event.deltaMode===1?16:event.deltaMode===2?el.clientHeight:1;
   zoomAt(zoomValue.current*Math.exp(-event.deltaY*unit*.002),{x:event.clientX-bounds.left,y:event.clientY-bounds.top});
  };
  el.addEventListener('wheel',onWheel,{passive:false});
  return()=>el.removeEventListener('wheel',onWheel);
 },[zoomAt,viewport]);
 return {canvas,zoomAt,zoomValue};
}
