# リーチ麻雀アプリ

スマホ向けの4人打ちリーチ麻雀(人間1人対CPU3人)．開発中で，現在は局の進行までが動きます(画面は未実装)．

- [設計書](docs/design.md)
- [麻雀の入門](docs/mahjong-basics.md)
- [手計算の例の一覧](docs/scoring-examples.md)

## 使い方(Node.js 22.18 以上)

```
npm install
npm test          # テスト
npm run typecheck # 型検査
npm run sim -- 1000   # 無作為に打つ4人で1000局を自動対局し，整合性を検査
npm run replay -- 1   # 1局の流れを文字で表示(番号を変えると別の局)
npm run score -- 222345m444p66s88s 6s ron   # 点数を調べる
```
