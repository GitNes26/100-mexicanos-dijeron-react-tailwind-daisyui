const { protocol, hostname, host } = window.location;
const env = {
   VITE_WS_URL: import.meta.env.VITE_WS_URL || (protocol === "https:" ? `wss://${host}/ws` : `ws://${hostname}:3001`)
};

export default env;
