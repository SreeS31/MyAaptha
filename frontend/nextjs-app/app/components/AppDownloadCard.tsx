import Image from 'next/image';
import {androidApkSize,androidRelease,iphoneInstallLink} from '../lib/mobile-download';
import './app-download.css';

export default function AppDownloadCard(){
 const iphone=iphoneInstallLink();
 return <section className="app-download-card" aria-label="Mobile app downloads"><div className="app-download-badge" aria-hidden="true">↓</div><div className="app-download-copy"><span className="app-download-eyebrow">ANDROID &amp; IPHONE</span><h2>Take MyAaptha with you</h2><p>Android app · iPhone web app</p><small>Android v{androidRelease.version} · {androidRelease.minimumAndroid}+ · {androidApkSize}</small><div className="app-download-actions"><a className="app-download-primary" href={androidRelease.apkUrl}>Download Android APK</a><a href={iphone?.href||'/download#iphone'}>{iphone?.label||'Use on iPhone'}</a><a href="/download">Download page & share link</a></div>{!iphone&&<p className="app-download-ios-status">Native iPhone beta is not available yet.</p>}</div><a className="app-download-qr" href="/download" aria-label="Open the mobile app download page"><Image src={androidRelease.qrImage} width={104} height={104} unoptimized alt="QR code for the MyAaptha mobile download page"/><span>Scan on your phone</span></a></section>;
}
