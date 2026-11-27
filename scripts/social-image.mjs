import { chromium } from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
await page.goto('http://127.0.0.1:4173/social.svg');
await page.screenshot({path:'public/social.png'});await browser.close();console.log('Created the new scoreboard social preview.');
