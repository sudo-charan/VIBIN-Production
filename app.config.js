// EAS supplies the Android Firebase client configuration as a file variable.
// Never use the private FCM service-account key as an app configuration file.
module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON;
  if (!file) return config;
  return { ...config, android: { ...config.android, googleServicesFile: file } };
};
