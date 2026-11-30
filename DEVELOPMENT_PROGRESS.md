# 料理画像の改善
開始時点 main 49c0a7c。IndexedDB RecipeLab.Local v2、既存10ストアとバックアップ形式を継続する。
- 調査済み：URL取得、編集確認、写真保存、履歴、献立、PWA更新。直近の修正は人数不明とクリップボードJSON補正。
- 対象ページのHTMLにRecipe.image、og:image、VideoObjectを確認。通常のブラウザfetchを使用する。
- 現在：画像候補の抽出と共通の画像選択フォームを実装中。
- 次：保存時の写真変更を原子的に適用、登録と詳細へ接続、回帰試験、キャッシュ更新、公開確認。

実装済み。external.mjs は画像候補の順位付け、photos.mjs は確認・取込・AI指示文・表示調整、editor.mjs は登録確認と人数・JSON、db.mjs は写真とレシピの同時確定、planner.mjs・ui.mjs・style.css は写真表示、sw.js はキャッシュ更新を担当。
全モジュール構文、差分チェック、既存単体テスト11件は合格。実機のカメラ、HEIC、ChatGPTとの往復は未確認。公開後はPages配信ファイルと画面を確認する。
