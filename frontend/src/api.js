// If running in Codespaces or remote environment, set REACT_APP_API_URL in .env
// For local development, leave empty — setupProxy.js handles forwarding
const BASE = process.env.REACT_APP_API_URL || '';
export default BASE;
