# リーチ麻雀アプリ

スマホ向けの4人打ちリーチ麻雀(人間1人対CPU3人)．開発中で，現在は点数計算までが動きます．

- [設計書](docs/design.md)
- [麻雀の入門](docs/mahjong-basics.md)
- [手計算の例の一覧](docs/scoring-examples.md)

## 使い方(Node.js 22.18 以上)

```
npm install
npm test          # テスト
npm run typecheck # 型検査
npm run score -- 222345m444p66s88s 6s ron   # 点数を調べる
```
