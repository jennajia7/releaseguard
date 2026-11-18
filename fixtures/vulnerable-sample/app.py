# Intentionally vulnerable. Ground truth for the "100% seeded detection" metric.
# Every bug is listed in README.md; do not fix them.
import sqlite3
import subprocess

DB_PASSWORD = "hunter2"  # SEED-4: hardcoded credential


def get_user(user_id):
    conn = sqlite3.connect("app.db")
    cur = conn.cursor()
    cur.execute(f"SELECT * FROM users WHERE id = {user_id}")  # SEED-2: SQL injection
    return cur.fetchone()


def calculate(expression):
    return eval(expression)  # SEED-1: code execution


def ping(host):
    return subprocess.run("ping -c 1 " + host, shell=True)  # SEED-3: command injection
