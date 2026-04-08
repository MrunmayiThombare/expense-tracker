from http.server import HTTPServer, BaseHTTPRequestHandler
import json
import os

# Ensure the directory exists
CSV_FILE = os.path.abspath("backend/data/expenses.csv")
os.makedirs(os.path.dirname(CSV_FILE), exist_ok=True)

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path == "/add":
            length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(length)
            data = json.loads(body)

            # Append to CSV: type, category, amount, date
            with open(CSV_FILE, "a") as f:
                f.write(f"{data['type']},{data['category']},{data['amount']},{data['date']}\n")
            
            print(f"✅ Data Saved: {data}")

            self.send_response(200)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(b"OK")

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

print("🚀 Server running on http://localhost:5000")
HTTPServer(("localhost", 5000), Handler).serve_forever()