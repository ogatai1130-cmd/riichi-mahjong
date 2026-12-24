# リーチ麻雀アプリ

スマホ向けの4人打ちリーチ麻雀(人間1人対CPU3人)．CPU の強さは2段階から選べます．
スマホのホーム画面に追加でき，オフラインで動き，途中の対局を自動で保存します．

**遊ぶ: <https://ogatai1130-cmd.github.io/riichi-mahjong/>**

- [設計書](docs/design.md)
- [公開とインストールの手順](docs/publish.md)
- [麻雀の入門](docs/mahjong-basics.md)
- [手計算の例の一覧](docs/scoring-examples.md)

## 使い方(Node.js 22.18 以上)

```
npm install
npm run dev       # 開発用サーバー．表示された Network のアドレスを，同じ Wi-Fi のスマホで開く
npm run build     # 公開用のファイルを dist に作る
npm test          # テスト
npm run typecheck # 型検査
npm run sim -- 1000          # CPU レベル1同士で1000局を自動対局し，整合性を検査
npm run sim -- 1000 level2   # レベル2同士
npm run compare -- 50        # レベル1とレベル2を対戦させて，強さを比べる(100半荘)
npm run sim -- 1000 random   # 無作為に打つ4人で，広い範囲の局面を検査
npm run licenses > public/licenses.txt   # 依存パッケージを更新したら，著作権表示も作り直す
npm run replay -- 1   # 1局の流れを文字で表示(番号を変えると別の局)
npm run score -- 222345m444p66s88s 6s ron   # 点数を調べる
```
