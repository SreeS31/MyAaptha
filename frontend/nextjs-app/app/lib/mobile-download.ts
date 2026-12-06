import release from '../../public/mobile-app-release.json';
import iphone from '../../public/ios-app-release.json';
export const androidRelease=release;
export const androidApkSize=`${(release.bytes/1000000).toFixed(1)} MB`;
export const iosRelease=iphone;
// Public install links must lead to Apple's distribution services, never unsigned binaries.
export function iphoneInstallLink(value:{testFlightUrl:unknown;appStoreUrl:unknown}=iphone):{href:string;label:string}|null{
 if(typeof value.testFlightUrl==='string'&&/^https:\/\/testflight\.apple\.com\/join\/[A-Za-z0-9]{8}$/.test(value.testFlightUrl))return {href:value.testFlightUrl,label:'Install iPhone beta'};
 if(typeof value.appStoreUrl==='string'&&/^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/[A-Za-z0-9%._~-]+\/id[0-9]+$/.test(value.appStoreUrl))return {href:value.appStoreUrl,label:'Download on the App Store'};
 return null;
}
