"""FIVE-O table title for both clients. Keep the full lobby banner unchanged."""
from hashlib import sha256
from base64 import b64decode
from urllib.parse import quote
import re

# Mask the lettering on the original 792 x 352 lobby artwork. Coordinates use
# a 3x viewBox so thin silver edges and the opening inside O stay transparent
# where the table's gradient should show through.
_OUTLINE = (
    'M46 330 159 99 151 81 357 78 327 138 217 139 198 175 288 174 262 231 175 232 135 331Z '
    'M250 330 368 94 360 79 446 78 337 330Z '
    'M419 327 454 90 447 78 526 77 504 234 623 77 703 75 514 328Z '
    'M587 327 705 86 700 75 895 72 865 134 755 135 738 169 829 168 804 226 713 226 694 266 820 257 794 325Z '
    'M837 224 861 173 950 171 926 224Z '
    'M938 261 1007 108Q1023 85 1067 64L1196 62Q1233 86 1234 120L1173 277Q1134 316 1107 321L974 322Q941 311 938 261Z '
    'M1025 251 1074 139Q1082 127 1095 127L1136 126Q1149 126 1145 139L1098 249Q1091 260 1076 260L1038 260Q1024 260 1025 251Z'
)
_MASK = quote('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2376 1056" preserveAspectRatio="none">'
              '<path transform="translate(0 300)" fill="white" fill-rule="evenodd" d="'+_OUTLINE+'"/></svg>',safe='')
_OLD = '#root .ft-title .ft-nameplate{justify-self:center;display:block;width:clamp(74px,10vh,100px);aspect-ratio:3.85;line-height:0;color:transparent;text-shadow:none;background:var(--pt-five-logo) left 44% / 192% auto no-repeat;overflow:hidden;border-radius:4px}'
_NEW = """/* Keep the original chrome finish on the shared WORLD and club table title. */
#root .ft-table .ft-title .ft-nameplate{position:relative;display:grid;place-items:center;justify-self:center;width:clamp(74px,10vh,100px);max-width:100%;aspect-ratio:3.85;overflow:hidden;white-space:nowrap;background:none;color:#f5fdff}
@supports ((-webkit-mask-image:linear-gradient(white,white)) or (mask-image:linear-gradient(white,white))){
 @media (forced-colors:none){
  #root .ft-table .ft-title .ft-nameplate{line-height:0;color:transparent;text-shadow:none;filter:drop-shadow(0 1px 1px #02142d) drop-shadow(0 0 3px #35beff80)}
  #root .ft-table .ft-title .ft-nameplate::before{
   content:"";position:absolute;pointer-events:none;left:-1.8669%;top:-105.625%;width:192.85714%;height:330%;
   background:var(--pt-five-logo) center/100% 100% no-repeat;
   --ft-title-mask:url("data:image/svg+xml,%%MASK%%");
   -webkit-mask:var(--ft-title-mask) center/100% 100% no-repeat;
   mask:var(--ft-title-mask) center/100% 100% no-repeat;
  }
 }
}""".replace('%%MASK%%',_MASK)

def transform(s):
    art = re.findall(r'--pt-five-logo:url\("data:image/webp;base64,([^"]+)"\)',s)
    if len(art) != 1 or sha256(b64decode(art[0],validate=True)).hexdigest() != 'e9578ed8c909af6495442ed15392a0c7d44308b253a54875d4348108afd2c6d3':
        raise ValueError('Unexpected FIVE-O artwork')
    if s.count(_OLD)!=1 or '--ft-title-mask' in s:
        raise ValueError('Unexpected FIVE-O title')
    return s.replace(_OLD,_NEW,1)
