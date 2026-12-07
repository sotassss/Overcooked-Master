// ひょっこりシェフ（簡単版）: シリアルで指令を受け取り、サーボで紙の顔を上下させる
//
// 配線: サーボ RB90 の 茶=GND, 赤=5V, 黄=信号 → Arduino のデジタル9番ピン（基板の表示は「~9」）
// 通信: 115200 bps、1行1指令（改行で終わる）
//
//   PC → Arduino
//     P<id>,<hold_ms>   顔を上げ、hold_ms ミリ秒とどめてから下げる（例: P1,3000）
//     D                 すぐに下げる
//     E1 / E0           動作を許可 / 禁止（低 salience 条件では E0）
//     Q                 時刻合わせ（Arduino の millis() を返す）
//     T                 テスト（P0,2000 と同じ）
//     C<角度>           角度合わせ用: その角度へ動かして止める（例: C90）。DOWN_DEG / UP_DEG を決めるときに使う
//
//   Arduino → PC（時刻はすべて Arduino の millis()）
//     A<id>,<ms>        指令を受け取った（ack）
//     U<id>,<ms>        上げ終わった（推定。UP_MS 経過後）
//     H<id>,<ms>        下げ終わった
//     S<id>,<ms>        禁止中なので動かなかった
//     Q<ms>             Q への応答
//     R                 起動した（隠れ位置にいる）
//
// 調整するところ: DOWN_DEG / UP_DEG（隠れ位置・出現位置の角度）、UP_MS、DOWN_MS

#include <Servo.h>

const int   SERVO_PIN = 9;     // デジタル9番ピン（基板の表示は「~9」）
const int   DOWN_DEG  = 180;   // 隠れ位置（レバーが真下）。実機に合わせて調整
const int   UP_DEG    = 0;     // 出現位置（レバーが真上）。実機に合わせて調整
const unsigned long UP_MS   = 350;   // 上げにかかる時間の目安（9g クラスのサーボで180°。実機で調整）
const unsigned long DOWN_MS = 1000;  // 下げにかける時間（ゆっくり）
const unsigned long MAX_HOLD_MS = 10000;

Servo servo;
bool enabled = true;
String line;

void moveFast(int deg, unsigned long waitMs) {
  servo.attach(SERVO_PIN);
  servo.write(deg);
  delay(waitMs);
  servo.detach();               // 止まったら信号を切る（唸り音を抑える）
}

void moveSlow(int fromDeg, int toDeg, unsigned long totalMs) {
  servo.attach(SERVO_PIN);
  const int steps = 50;
  for (int i = 1; i <= steps; i++) {
    servo.write(fromDeg + (long)(toDeg - fromDeg) * i / steps);
    delay(totalMs / steps);
  }
  delay(150);
  servo.detach();
}

void pop(long id, unsigned long holdMs) {
  Serial.print('A'); Serial.print(id); Serial.print(','); Serial.println(millis());
  if (!enabled) {
    Serial.print('S'); Serial.print(id); Serial.print(','); Serial.println(millis());
    return;
  }
  if (holdMs > MAX_HOLD_MS) holdMs = MAX_HOLD_MS;
  moveFast(UP_DEG, UP_MS);
  Serial.print('U'); Serial.print(id); Serial.print(','); Serial.println(millis());
  // 保持中も D（すぐ下げる）を受け付ける
  unsigned long t0 = millis();
  while (millis() - t0 < holdMs) {
    if (Serial.available() && Serial.peek() == 'D') { Serial.read(); break; }
    delay(5);
  }
  moveSlow(UP_DEG, DOWN_DEG, DOWN_MS);
  Serial.print('H'); Serial.print(id); Serial.print(','); Serial.println(millis());
}

void handle(const String& s) {
  if (s.length() == 0) return;
  char c = s.charAt(0);
  if (c == 'P') {
    int comma = s.indexOf(',');
    long id = s.substring(1, comma < 0 ? s.length() : comma).toInt();
    unsigned long hold = comma < 0 ? 3000 : (unsigned long)s.substring(comma + 1).toInt();
    pop(id, hold);
  } else if (c == 'T') {
    pop(0, 2000);
  } else if (c == 'D') {
    moveSlow(UP_DEG, DOWN_DEG, DOWN_MS);
  } else if (c == 'E') {
    enabled = s.charAt(1) == '1';
  } else if (c == 'C') {
    int deg = constrain(s.substring(1).toInt(), 0, 180);
    moveFast(deg, 500);
    Serial.print('C'); Serial.println(deg);
  } else if (c == 'Q') {
    Serial.print('Q'); Serial.println(millis());
  }
}

void setup() {
  Serial.begin(115200);
  moveFast(DOWN_DEG, 600);      // 起動時は隠れ位置へ
  Serial.println('R');
}

void loop() {
  while (Serial.available()) {
    char ch = (char)Serial.read();
    if (ch == '\n' || ch == '\r') { line.trim(); handle(line); line = ""; }
    else if (line.length() < 32) line += ch;
  }
}
