import base from './games.playwright.config.mjs';
export default {...base,testMatch:'exit.spec.mjs',timeout:60000,fullyParallel:true,workers:3,outputDir:'../../.cache/exit-results'};
