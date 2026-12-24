// Sends every uicraft.in request to the same path on www.uicraft.in.
const worker = {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = "www.uicraft.in";
    url.port = "";
    return Response.redirect(url.href, 308);
  },
};

export default worker;
