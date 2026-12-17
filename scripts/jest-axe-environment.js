const ReactNativeEnvironment = require('@react-native/jest-preset/jest/react-native-env');
const { JSDOM } = require('jsdom');

// React Native sets global.window itself. Give axe a separate DOM for the rendered HTML.
module.exports = class AxeEnvironment extends ReactNativeEnvironment {
  async setup() {
    await super.setup();
    this.dom = new JSDOM();
    this.global.document = this.dom.window.document;
  }

  async teardown() {
    this.dom.window.close();
    await super.teardown();
  }
};
