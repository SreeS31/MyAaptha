import type {MetadataRoute} from 'next';
export default function manifest():MetadataRoute.Manifest{
 return {id:'/',name:'MyAaptha',short_name:'MyAaptha',description:'Your people, memories and personal workspace.',start_url:'/dashboard',scope:'/',display:'standalone',background_color:'#f4f8fb',theme_color:'#1d6470',icons:[{src:'/myaaptha-logo.png',sizes:'1254x1254',type:'image/png',purpose:'any'}]};
}
