// 還原備份後會重新整理網頁；這段期間不要讓關閉頁面時的自動儲存蓋掉剛還原的資料
let restoring = false

export const markRestoring = () => {
  restoring = true
}

export const isRestoring = () => restoring
