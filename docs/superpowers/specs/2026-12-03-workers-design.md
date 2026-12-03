# Workers and monthly salary: design

Approved in chat on 2026-12-03.

## Why
The owner pays factory workers a fixed monthly salary. He wants:
- attendance that runs by itself, so he only notes the exceptions;
- a clear month view for each worker, showing days, cuts, advances (upaad) and what is still to pay.

## Decisions (from the owner)
- **Pay:** a fixed monthly salary.
- **Attendance:** every working day counts as present automatically. The owner only enters exceptions.
- **The month view shows:**
  - each day;
  - the salary earned so far and for the full month;
  - advances (upaad);
  - what is left to pay.

## Builder's calls
- **Worker record:** name, phone, monthly salary, entry and exit times, weekly off (default Sunday), joining date, and an optional leaving date.
- **One day's pay** = monthly salary ÷ days in that month. The weekly off is paid.
- **One hour's pay** = one day's pay ÷ shift hours, where shift hours = exit time − entry time.
- **Exceptions:** at most one per worker per day:
  - absent: −1 day;
  - half day: −½ day;
  - left early / came late: −hours;
  - overtime: +hours;
  - paid leave: no cut;
  - present: back to normal.
- **Days that earn nothing:** days before joining or after leaving, and days that haven't happened yet. The month view shows "earned so far" and "full month".
- **Payments:** an advance or a salary payment, with a date, an amount and the month it counts against.
- **What is left to pay** is a running balance: everything earned since joining, up to the end of the month shown, minus everything paid. An advance larger than one month's pay simply comes off the next month.
- **Shops and expenses:** salary is kept separate from the two shops' party accounts. Salary payments are not copied into Expenses for now.
- **Deleting:** nothing is hard-deleted. A wrong exception is reset by setting the day back to "present". Payments are soft-deleted.
