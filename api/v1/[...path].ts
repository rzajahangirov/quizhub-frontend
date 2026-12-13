import { relay } from '../../server/quizhub-staging-relay.js';

export default {
  fetch(request: Request) {
    return relay(request, process.env);
  },
};
