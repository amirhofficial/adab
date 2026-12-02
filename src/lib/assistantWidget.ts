/** ویجت گفتگوی دستیار هوشمند — دکمهٔ شناور و پنل گفتگو (بدون تغییر در چیدمان صفحات) */
import { html, Html } from './html';

export function assistantWidget(): Html {
  return html`
  <div class="assistant" id="assistant" data-endpoint="/api/assistant" hidden>
    <button class="assistant__fab" type="button" data-assistant-open aria-expanded="false" aria-controls="assistantPanel">
      <svg class="icon" aria-hidden="true"><use href="#i-chat"/></svg>
      <span>دستیار مدرسه</span>
    </button>

    <div class="assistant__panel" id="assistantPanel" role="dialog" aria-labelledby="assistantTitle" hidden>
      <div class="assistant__head">
        <div>
          <p class="assistant__eyebrow">پاسخگوی هوشمند</p>
          <h2 class="assistant__title" id="assistantTitle">دستیار مدرسه</h2>
        </div>
        <button class="assistant__close" type="button" data-assistant-close aria-label="بستن دستیار">
          <svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>
        </button>
      </div>

      <div class="assistant__log" id="assistantLog" aria-live="polite" aria-relevant="additions"></div>

      <div class="assistant__suggest" id="assistantSuggest">
        <button type="button" data-question="برنامه هفتگی کلاس دهم تجربی ۱ را نشان بده">برنامه هفتگی</button>
        <button type="button" data-question="آخرین اخبار و اطلاعیه‌های مدرسه چیست؟">آخرین اخبار</button>
        <button type="button" data-question="افتخارات اخیر دانش‌آموزان را بگو">افتخارات</button>
        <button type="button" data-question="شماره تلفن و نشانی مدرسه چیست؟">راه‌های ارتباطی</button>
      </div>

      <form class="assistant__form" id="assistantForm">
        <label class="sr-only" for="assistantInput">پیام شما به دستیار</label>
        <textarea class="assistant__input" id="assistantInput" name="message" rows="1" maxlength="1200" enterkeyhint="send" placeholder="سؤال خود را بنویسید…"></textarea>
        <button class="assistant__send" type="submit" data-assistant-send aria-label="ارسال پیام">
          <svg class="icon" aria-hidden="true"><use href="#i-send"/></svg>
        </button>
      </form>

      <p class="assistant__note">پاسخ‌ها با هوش مصنوعی و بر اساس محتوای همین سایت ساخته می‌شوند؛ برای امور رسمی با دفتر مدرسه تماس بگیرید.</p>
    </div>
  </div>`;
}
