/* ClipFeather — result stat labels for ko/en/ja (extends CF_I18N, loaded right after assets/i18n.js) */
(function () {
  'use strict';
  var d = window.CF_I18N;
  if (!d) return;
  var extra = {
    ko: {
      'common.music': '음악', 'common.volume': '음량', 'common.subtitles': '자막', 'common.count': '{0}개',
      'common.removed': '제거', 'common.places': '{0}곳', 'common.clipcount': '{0}개',
      'common.speed': '속도', 'common.time': '시간', 'common.title': '제목', 'common.range': '구간'
    },
    en: {
      'common.music': 'Music', 'common.volume': 'Volume', 'common.subtitles': 'Subtitles', 'common.count': '{0}',
      'common.removed': 'Cuts', 'common.places': '{0}', 'common.clipcount': '{0}',
      'common.speed': 'Speed', 'common.time': 'Time', 'common.title': 'Title', 'common.range': 'Range'
    },
    ja: {
      'common.music': '音楽', 'common.volume': '音量', 'common.subtitles': '字幕', 'common.count': '{0}件',
      'common.removed': 'カット', 'common.places': '{0}か所', 'common.clipcount': '{0}本',
      'common.speed': '速度', 'common.time': '時間', 'common.title': '見出し', 'common.range': '区間'
    }
  };
  for (var l in extra) {
    if (!d[l]) continue;
    for (var k in extra[l]) d[l][k] = extra[l][k];
  }
})();
