import os
import socket
import threading


LISTEN_HOST = os.getenv("PROXY_BRIDGE_LISTEN_HOST", "0.0.0.0")
LISTEN_PORT = int(os.getenv("PROXY_BRIDGE_LISTEN_PORT", "17890"))
TARGET_HOST = os.getenv("PROXY_BRIDGE_TARGET_HOST", "127.0.0.1")
TARGET_PORT = int(os.getenv("PROXY_BRIDGE_TARGET_PORT", "7890"))


def relay(reader: socket.socket, writer: socket.socket) -> None:
    try:
        while True:
            chunk = reader.recv(65536)
            if not chunk:
                break
            writer.sendall(chunk)
    except OSError:
        pass
    finally:
        try:
            writer.shutdown(socket.SHUT_WR)
        except OSError:
            pass


def handle(client: socket.socket) -> None:
    upstream = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        upstream.connect((TARGET_HOST, TARGET_PORT))
        threads = [
            threading.Thread(target=relay, args=(client, upstream), daemon=True),
            threading.Thread(target=relay, args=(upstream, client), daemon=True),
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
    finally:
        client.close()
        upstream.close()


def main() -> None:
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((LISTEN_HOST, LISTEN_PORT))
    server.listen()
    while True:
        client, _ = server.accept()
        threading.Thread(target=handle, args=(client,), daemon=True).start()


if __name__ == "__main__":
    main()
