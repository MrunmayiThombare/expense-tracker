import json
import os
from http.server import HTTPServer, BaseHTTPRequestHandler

# Absolute path setup
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_FILE = os.path.join(BASE_DIR, "data", "expenses.csv")

class SimpleBridge(BaseHTTPRequestHandler):
    def _set_headers(self):
        self.send_response(200)
        self.send_header("Content-type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_OPTIONS(self):
        self._set_headers()

    def do_POST(self):
        if self.path == "/add":
            length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(length)
            data = json.loads(post_data)

            os.makedirs(os.path.dirname(CSV_FILE), exist_ok=True)
            
            # Save to CSV
            with open(CSV_FILE, "a", encoding="utf-8") as f:
                if os.stat(CSV_FILE).st_size == 0:
                    f.write("type,category,amount,date\n")
                f.write(f"{data['type']},{data['category']},{data['amount']},{data['date']}\n")
            
            print(f"--- LOG: {data['type'].upper()} SAVED ---")
            self._set_headers()
            self.wfile.write(json.dumps({"status": "success"}).encode())

if __name__ == "__main__":
    print(f"Bridge running at http://localhost:5000")
    HTTPServer(("localhost", 5000), SimpleBridge).serve_forever()