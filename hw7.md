# 作業七：實體關係圖（ERD）

## 一、專題名稱

校園運動場地預約系統（Campus Sports Facility Reservation System）

第一組：陳政佑 C113118108、王昱翔 C113118131、蔡哲恩 C113118136、巫亭叡 C113118140

## 二、設計說明

本作業依照作業三的需求分析、作業四的 UML 類別圖與作業六的螢幕分鏡板，設計系統的實體關係圖（Entity Relationship Diagram, ERD）。

圖中 `PK` 代表主鍵，`FK` 代表外鍵。`||` 表示恰好一筆，`|o` 表示零或一筆，`o{` 表示零至多筆。

本系統目前實際使用 Supabase 資料庫，主要資料表為 `profiles`、`facilities` 與 `reservations`，登入帳號則由 Supabase Auth 的使用者資料管理。ERD 中另外列出時段、場地開放規則與預約狀態歷程，說明系統設計時需要考慮的資料關係。

## 三、實體關係圖

```mermaid
erDiagram
    AuthUser {
        uuid id PK
        string email
        string password_hash
        datetime created_at
    }

    Profile {
        uuid id PK, FK
        string name
        string role
        datetime created_at
    }

    Facility {
        string id PK
        string name
        string type
        string icon
        string location
        int open_hour
        int close_hour
        string status
    }

    TimeSlot {
        string slot_id PK
        string facility_id FK
        date date
        int hour
        boolean is_available
    }

    Reservation {
        uuid id PK
        string facility_id FK
        uuid user_id FK
        date date
        int hour
        string student
        string status
        datetime created_at
        datetime cancelled_at
    }

    ReservationHistory {
        uuid history_id PK
        uuid reservation_id FK
        uuid changed_by FK
        string old_status
        string new_status
        datetime changed_at
    }

    FacilityClosure {
        uuid closure_id PK
        string facility_id FK
        date start_date
        date end_date
        string reason
    }

    AuthUser ||--|| Profile : "對應使用者資料"
    Facility ||--o{ TimeSlot : "產生可預約時段"
    Facility ||--o{ Reservation : "被預約"
    Profile ||--o{ Reservation : "建立預約"
    TimeSlot |o--o{ Reservation : "對應預約時段"
    Reservation ||--o{ ReservationHistory : "狀態變更歷程"
    Profile ||--o{ ReservationHistory : "執行取消或修改"
    Facility ||--o{ FacilityClosure : "暫停開放期間"
```

## 四、實體說明

| 實體 | 用途 | 主鍵 | 其他屬性（含外鍵） |
|---|---|---|---|
| AuthUser | 儲存登入帳號與密碼驗證資料 | `id` | email、password_hash、created_at |
| Profile | 儲存使用者姓名與角色，分為學生與管理員 | `id` | name、role、created_at |
| Facility | 儲存運動場地基本資料與開放時間 | `id` | name、type、icon、location、open_hour、close_hour、status |
| TimeSlot | 表示某場地在某日期的一小時時段 | `slot_id` | facility_id、date、hour、is_available |
| Reservation | 儲存學生預約場地的紀錄 | `id` | facility_id、user_id、date、hour、student、status、created_at、cancelled_at |
| ReservationHistory | 記錄預約建立、取消等狀態變化 | `history_id` | reservation_id、changed_by、old_status、new_status、changed_at |
| FacilityClosure | 記錄場地維修或暫停開放期間 | `closure_id` | facility_id、start_date、end_date、reason |

## 五、關係與業務規則

| 關係 | 基數與業務規則 |
|---|---|
| AuthUser 與 Profile | 一個登入帳號對應一筆使用者資料；Profile 的 `id` 同時是主鍵與外鍵，角色只能是 student 或 admin。 |
| Facility 與 TimeSlot | 一個場地可依開放時間產生多個日期與小時時段；每個時段只屬於一個場地。 |
| Facility 與 Reservation | 一個場地可以有多筆預約紀錄；每筆預約只對應一個場地。 |
| Profile 與 Reservation | 一位學生可以建立多筆預約；每筆預約只能屬於一位學生。學生只能取消自己的預約，管理員可以取消任何人的預約。 |
| TimeSlot 與 Reservation | 同一場地、同一日期、同一小時只能有一筆有效預約，避免兩位學生同時預約造成重複預約。已取消的預約不占據時段。 |
| Reservation 與 ReservationHistory | 一筆預約可以有多筆狀態歷程，例如建立預約與取消預約；每筆歷程只屬於一筆預約。 |
| Profile 與 ReservationHistory | 一位使用者可以執行多次預約狀態變更；管理員取消他人預約時，也要記錄執行者。 |
| Facility 與 FacilityClosure | 一個場地可以有多段暫停開放期間；關閉期間內的時段不能被預約。 |

## 六、組合實體說明

Reservation 是本系統最重要的組合實體，因為一筆預約同時連接學生、場地、日期與時段：

- 一位學生可以預約多個不同時段。
- 一個場地時段在有效狀態下只能被一位學生預約。
- 預約取消後，狀態改為 cancelled，並記錄取消時間，原時段重新開放。
- 資料庫以 `facility_id + date + hour` 的有效預約唯一限制，防止同時送出預約時發生重複預約。

ReservationHistory 則記錄預約與執行者之間的關係，讓系統可以追蹤預約是被學生本人取消，還是由管理員取消。

## 七、與實際資料庫的對應

| ERD 實體 | 實際資料表或處理方式 |
|---|---|
| AuthUser | Supabase Auth 使用者資料 |
| Profile | `profiles` 資料表，儲存姓名與 student／admin 角色 |
| Facility | `facilities` 資料表，儲存場地名稱、類型、位置、開放時間與狀態 |
| Reservation | `reservations` 資料表，儲存場地、使用者、日期、小時、學生姓名與預約狀態 |
| TimeSlot | 不另外建表，由場地開放時間、預約日期與小時計算產生 |
| ReservationHistory | 目前以預約狀態與取消時間記錄，未來可另外建表保存完整歷程 |
| FacilityClosure | 目前以場地 status 表示開放或關閉，未來可擴充為指定日期區間關閉 |

## 八、與其他作業的對應

| 作業 | 對應內容 |
|---|---|
| 作業三：需求分析 | 使用者登入、場地查詢、場地預約、取消預約與場地管理，都能對應到 Profile、Facility 與 Reservation。 |
| 作業四：UML 類別圖 | User 對應 AuthUser 與 Profile，Facility 對應場地實體，TimeSlot 對應時段，Reservation 對應預約紀錄。 |
| 作業六：螢幕分鏡板 | 首頁與時段查詢讀取 Facility 和 Reservation；我的預約依 Profile 查詢；管理員畫面可管理 Facility 與全部 Reservation。 |

## 九、作業七總結

本次作業完成校園運動場地預約系統的實體關係圖，說明使用者、場地、時段與預約紀錄之間的關係。

其中最重要的規則是同一場地、同一日期、同一時段只能有一筆有效預約。透過主鍵、外鍵與唯一限制，系統可以避免重複預約，也能區分學生與管理員的權限，確保預約資料正確且容易管理。
