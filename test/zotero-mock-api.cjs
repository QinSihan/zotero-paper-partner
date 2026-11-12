const { createServer } = require("node:http");
const { createInterface } = require("node:readline");

const pending = [];
let requests = 0;
const server = createServer((request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (request.url !== "/v1/chat/completions") {
        response.writeHead(404).end();
        return;
    }
    if (request.method === "OPTIONS") {
        response.writeHead(204).end();
        return;
    }
    if (request.method !== "POST") {
        response.writeHead(405).end();
        return;
    }

    request.once("end", () => {
        pending.push(response);
        console.log("Request " + ++requests + " held. Press Enter for success or type error.");
    });
    request.resume();
});

server.listen(8765, "127.0.0.1", () => {
    console.log("Mock API at http://127.0.0.1:8765/v1/chat/completions");
});

createInterface({ input: process.stdin }).on("line", line => {
    const command = line.trim();
    if (command !== "" && command !== "error") {
        console.log("Press Enter for success or type error.");
        return;
    }

    while (pending[0]?.destroyed) pending.shift();
    const response = pending.shift();
    if (!response) return;
    if (command === "error") {
        response.writeHead(503, { "Content-Type": "text/plain" }).end("Simulated API failure");
        return;
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        choices: [{ message: { content: "A fixed test answer." }, finish_reason: "stop" }],
    }));
});
