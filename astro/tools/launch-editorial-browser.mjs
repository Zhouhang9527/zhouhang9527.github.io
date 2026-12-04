import {chromium, firefox, webkit} from 'playwright';

export async function launchEditorialBrowser() {
  const engine = process.env.EDITORIAL_TEST_ENGINE || 'chromium';
  if (engine === 'chromium') return chromium.launch({
    executablePath:process.env.EDITORIAL_TEST_CHROME,headless:true,
    args:['--mute-audio','--disable-background-networking'],
  });
  if (engine === 'firefox') return firefox.launch({headless:true, firefoxUserPrefs:{
    'media.volume_scale':'0.0',
    'media.autoplay.default':5,
    'network.captive-portal-service.enabled':false,
    'network.connectivity-service.enabled':false,
  }});
  if (engine === 'webkit') return webkit.launch({headless:true});
  throw new Error('EDITORIAL_TEST_ENGINE must be chromium, firefox or webkit');
}
