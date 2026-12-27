import base from './games.playwright.config.mjs';
export default {...base,testMatch:'fifteen.spec.mjs',timeout:60000,outputDir:'../../.cache/fifteen-results'};
