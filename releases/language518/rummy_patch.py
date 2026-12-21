"""Localize public Rummy labels in the verified embedded client, keeping IDs and values intact."""
import json
import re

# en | es | he | ru | ar | fr. Values are first-party interface text, never player data.
_LABELS = """Closed Rummy|Rummy cerrado|רמי סגור|Закрытый рамми|رامي مغلق|Rami fermé
Open Rummy|Rummy abierto|רמי הורדות|Открытый рамми|رامي مفتوح|Rami ouvert
Play Money Tables|Mesas virtuales|שולחנות וירטואליים|Виртуальные столы|طاولات افتراضية|Tables virtuelles
Club Tables|Mesas del club|שולחנות הקלאב|Столы клуба|طاولات النادي|Tables du club
Game rules|Reglas del juego|חוקי המשחק|Правила игры|قواعد اللعب|Règles du jeu
Sort tables|Ordenar mesas|מיון שולחנות|Сортировка столов|ترتيب الطاولات|Trier les tables
Sort|Ordenar|מיון|Сортировка|ترتيب|Trier
Favorites|Favoritas|מועדפים|Избранное|المفضلة|Favoris
High buy-in|Mayor entrada|כניסה גבוהה|Взнос по убыв.|أعلى دخول|Entrée décroiss.
Low buy-in|Menor entrada|כניסה נמוכה|Взнос по возр.|أقل دخول|Entrée croiss.
Most seated|Más jugadores|הכי הרבה שחקנים|Много игроков|الأكثر إشغالًا|Plus de joueurs
Most open|Más sitios|הכי הרבה מקומות|Много мест|الأكثر فراغًا|Places libres
New table|Nueva mesa|שולחן חדש|Новый стол|طاولة جديدة|Nouvelle table
No open tables|No hay mesas abiertas|אין שולחנות פתוחים|Нет открытых столов|لا توجد طاولات مفتوحة|Aucune table ouverte
Seats|Plazas|מושבים|Места|المقاعد|Places
Buy-in (Chips)|Entrada (fichas)|כניסה (צ׳יפים)|Взнос (фишки)|الدخول (رقائق)|Entrée (jetons)
Return to table|Volver|חזרה לשולחן|Вернуться|العودة للطاولة|Retour au jeu
Table details|Detalles de la mesa|פרטי השולחן|Об этом столе|تفاصيل الطاولة|Détails de la table
Unfavorite|Quitar de favoritas|הסרה מהמועדפים|Убрать из избранного|إزالة من المفضلة|Retirer des favoris
Favorite|Añadir a favoritas|הוספה למועדפים|В избранное|إضافة إلى المفضلة|Ajouter aux favoris
Return|Volver|חזרה|Назад|عودة|Retour
Waiting|Espera|בהמתנה|Ждём|انتظار|Attente
LIVE|EN JUEGO|פעיל|В ИГРЕ|مباشر|EN JEU
Results|Resultados|תוצאות|Итоги|النتائج|Résultats
Open|Abierto|הורדות|Открытый|مفتوح|Ouvert
Closed|Cerrado|סגור|Закрытый|مغلق|Fermé
/ point|/ pto|לנקודה|/ очко|لكل نقطة|/ pt
Fixed loss|Pérdida fija|הפסד קבוע|Фикс. проигрыш|خسارة ثابتة|Perte fixe
chips|fichas|צ׳יפים|фишек|رقائق|jetons
seats|plazas|מושבים|мест|مقاعد|places
seated|en juego|יושבים|за столом|جالسون|assis
View table|Ver mesa|צפייה בשולחן|К столу|عرض الطاولة|Voir la table
Watch|Mirar|צפייה|Смотреть|مشاهدة|Observer
Off|No|כבוי|Нет|متوقف|Non
None|Ninguna|ללא|Нет|لا توجد|Aucun
Turn time|Turno|זמן לתור|На ход|وقت الدور|Par tour
Per point|Por punto|לנקודה|За очко|لكل نقطة|Par point
First meld|Apertura|פתיחה|Выкладка|الافتتاح|Ouverture
Time bank|Reserva|בנק זמן|Резерв|وقت إضافي|Réserve
Table fee|Comisión|עמלה|Сбор|الرسوم|Frais
Club balance|Saldo del club|יתרה בקלאב|Баланс клуба|رصيد النادي|Solde du club
WORLD balance|Saldo WORLD|יתרה ב־WORLD|Баланс WORLD|رصيد WORLD|Solde WORLD
Chips needed|Faltan|חסרים|Не хватает|المطلوب|Manque
After joining|Saldo final|אחרי הכניסה|Останется|بعد الدخول|Solde restant
The join total includes the table fee.|El total incluye la comisión de la mesa.|סכום הכניסה כולל את עמלת השולחן.|В сумму входа включён сбор стола.|يشمل مبلغ الدخول رسوم الطاولة.|Le total inclut les frais de table.
The fee applies to human losses.|La comisión se aplica a las pérdidas de los jugadores humanos.|העמלה חלה על הפסדים של שחקנים אנושיים.|Сбор взимается с проигрышей людей.|تُحتسب الرسوم على خسائر اللاعبين البشريين.|Les frais portent sur les pertes des joueurs humains.
Computer-controlled players may also take part at some tables in the international game.|En algunas mesas del juego internacional también pueden participar jugadores controlados por el ordenador.|בחלק מהשולחנות במשחק הבינלאומי עשויים להשתתף גם שחקנים ממוחשבים|За некоторыми столами в международной игре также могут участвовать игроки под управлением компьютера.|قد يشارك أيضًا لاعبون يتحكم بهم الحاسوب على بعض طاولات اللعب الدولي.|Des joueurs contrôlés par ordinateur peuvent aussi participer à certaines tables du jeu international.
Join|Entrar|כניסה|Войти|دخول|Jouer
Buy-in|Entrada|דמי כניסה|Взнос|الدخول|Droit d’entrée
Close|Cerrar|סגירה|Закрыть|إغلاق|Fermer
Dismiss|Cerrar|סגירה|Закрыть|إغلاق|Fermer
Retry|Reintentar|ניסיון חוזר|Повторить|محاولة أخرى|Réessayer
Back to lobby|Volver a la sala|חזרה ללובי|Вернуться в лобби|العودة للردهة|Retour au salon
Lobby|Sala|לובי|Лобби|الردهة|Salon
Leave table|Salir de la mesa|עזיבת השולחן|Выйти из-за стола|مغادرة الطاولة|Quitter la table
Close table|Cerrar mesa|סגירת השולחן|Закрыть стол|إغلاق الطاولة|Fermer la table
Open seat|Libre|פנוי|Свободно|شاغر|Libre
You|Tú|אני|Вы|أنت|Vous
Stock|Mazo|קופה|Стопка|الكومة|Pioche
Draw from stock|Robar del mazo|לקיחה מהקופה|Взять из стопки|سحب من الكومة|Piocher
Discard pile|Descarte|ערימת השלכה|Сброс|كومة الرمي|Défausse
Add to group|Añadir al grupo|הוספה לקבוצה|Добавить в группу|إضافة للمجموعة|Ajouter au groupe
Zoom out|Alejar|הקטנה|Уменьшить|تصغير|Réduire
Zoom in|Acercar|הגדלה|Увеличить|تكبير|Agrandir
Undo|Deshacer|ביטול|Отменить|تراجع|Annuler
Reset board|Restablecer tablero|איפוס הלוח|Сбросить поле|إعادة ضبط اللوح|Réinitialiser le jeu
Arrange table|Ordenar mesa|סידור השולחן|Собрать поле|ترتيب الطاولة|Ranger la table
Group|Grupo|קבוצה|Группа|مجموعة|Groupe
Opening|Apertura|פתיחה|Выкладка|الافتتاح|Ouverture
Table groups|Grupos de la mesa|קבוצות על השולחן|Группы на столе|مجموعات الطاولة|Groupes sur la table
Complete each group|Completa cada grupo|צריך להשלים כל קבוצה|Завершите группы|أكمل كل مجموعة|Complétez les groupes
Reach 30 to open|Suma 30 para abrir|צריך 30 לפתיחה|Нужно 30 очков|اجمع 30 للافتتاح|30 points pour ouvrir
Ready to play|Listo para jugar|מוכן למשחק|Можно ходить|جاهز للعب|Prêt à jouer
Make a group or draw|Agrupa o roba|יצירת קבוצה או משיכה|Соберите или берите|شكّل مجموعة أو اسحب|Groupez ou piochez
Your turn · Draw|Tu turno · Roba|תורך למשוך|Ваш ход · Берите|دورك · اسحب|À vous de piocher
Ready to go out|Listo para cerrar|אפשר לסגור|Можно завершать|جاهز للإنهاء|Prêt à finir
Tap to discard|Toca para descartar|לחיצה להשלכה|Нажмите для сброса|اضغط للرمي|Touchez pour jeter
Fresh ×2|Repartir ×2|פריש ×2|Сдача ×2|توزيع ×2|Redonne ×2
Going out|Cierre|סגירה|Финиш|إنهاء|Fin
Discard|Descartar|השלכה|Сбросить|رمْي|Jeter
Draw|Robar|משיכה|Взять|سحب|Piocher
Tie|Empate|תיקו|Ничья|تعادل|Égalité
Play|Jugar|שחק|Сыграть|العب|Jouer
Waiting for players|Esperando jugadores|ממתינים לשחקנים|Ожидание игроков|بانتظار اللاعبين|En attente de joueurs
You win|¡Ganaste!|ניצחת!|Вы победили|لقد فزت|Vous avez gagné
Show hands|Ver manos|הצגת ידיים|Показать руки|عرض الأيدي|Voir les mains
Accepted|Aceptado|אושר|Принято|مقبول|Accepté
Cash out|Retirar|פדיון|Забрать|سحب الرصيد|Encaisser
Leave|Salir|יציאה|Выйти|مغادرة|Quitter
Play again|Repetir|לשחק שוב|Ещё раз|العب مجددًا|Rejouer
Watching|Observando|בצפייה|Просмотр|مشاهدة|Observation
Chat|Chat|צ׳אט|Чат|الدردشة|Chat
Rules|Reglas|חוקים|Правила|القواعد|Règles
Sound|Sonido|צליל|Звук|الصوت|Son
Empty space|Hueco libre|מקום פנוי|Свободное место|مساحة فارغة|Espace libre
Previous shelf|Fila anterior|שורה קודמת|Предыдущий ряд|الصف السابق|Rangée précédente
Next shelf|Fila siguiente|שורה הבאה|Следующий ряд|الصف التالي|Rangée suivante
Auto|Auto|אוטו׳|Авто|تلقائي|Auto
Sort automatically|Ordenar automáticamente|סידור אוטומטי|Автосортировка|ترتيب تلقائي|Tri automatique
Enable sound|Activar sonido|הפעלת צליל|Включить звук|تفعيل الصوت|Activer le son
Mute sound|Silenciar|השתקה|Выключить звук|كتم الصوت|Couper le son
Sound off|Sonido desactivado|הצליל כבוי|Звук выключен|الصوت متوقف|Son coupé
Sound on|Sonido activado|הצליל פעיל|Звук включён|الصوت يعمل|Son activé
Message|Mensaje|הודעה|Сообщение|رسالة|Message
Messages|Mensajes|הודעות|Сообщения|الرسائل|Messages
Table chat|Chat de la mesa|צ׳אט השולחן|Чат стола|دردشة الطاولة|Chat de la table
Message the table|Mensaje a la mesa|הודעה לשולחן|Написать в чат|رسالة إلى الطاولة|Écrire à la table
Send|Enviar|שליחה|Отправить|إرسال|Envoyer
Only seated players can send messages.|Solo los jugadores sentados pueden enviar mensajes.|רק שחקנים שיושבים בשולחן יכולים לשלוח הודעות.|Только игроки за столом могут отправлять сообщения.|يمكن فقط للجالسين على الطاولة إرسال رسائل.|Seuls les joueurs assis peuvent envoyer des messages.
No messages yet|Sin mensajes|אין עדיין הודעות|Сообщений пока нет|لا رسائل بعد|Aucun message
How to play|Cómo jugar|איך משחקים|Как играть|كيفية اللعب|Comment jouer
Run|Escalera|רצף|Ряд|تسلسل|Suite
Set|Grupo|קבוצה|Группа|مجموعة|Groupe
Got it|Entendido|הבנתי|Понятно|فهمت|Compris
Surrender hand?|¿Rendirse?|לוותר על היד?|Сдаться?|الانسحاب من الجولة؟|Abandonner la manche ?
Leave table?|¿Salir de la mesa?|לעזוב את השולחן?|Выйти из-за стола?|مغادرة الطاولة؟|Quitter la table ?
Chips forfeited|Fichas perdidas|צ׳יפים שיאבדו|Потеря фишек|الرقائق المفقودة|Jetons perdus
Chips returned|Fichas devueltas|צ׳יפים שיוחזרו|Возврат фишек|الرقائق المستردة|Jetons rendus
Your entire stack goes to the remaining players. You cannot rejoin this hand.|Todas tus fichas irán a los demás jugadores. No podrás volver a esta mano.|כל הצ׳יפים שלך בשולחן יעברו לשחקנים שנותרו. לא ניתן לחזור ליד הזו.|Все ваши фишки на столе перейдут остальным игрокам. Вернуться в эту раздачу нельзя.|ستذهب كل رقائقك على الطاولة إلى اللاعبين المتبقين. لا يمكنك العودة إلى هذه الجولة.|Tous vos jetons à la table iront aux autres joueurs. Vous ne pourrez pas revenir dans cette manche.
These chips will return to your balance.|Las fichas volverán a tu saldo.|הצ׳יפים יוחזרו ליתרה שלך.|Фишки вернутся на ваш баланс.|ستعود الرقائق إلى رصيدك.|Ces jetons seront rendus à votre solde.
Stay|Quedarme|להישאר|Остаться|البقاء|Rester
Surrender|Rendirse|ויתור|Сдаться|انسحاب|Abandonner
Redeal vote|Voto de reparto|הצבעת פריש|Голосование|تصويت إعادة التوزيع|Vote de redonne
New deal?|¿Volver a repartir?|לחלק מחדש?|Пересдать?|إعادة التوزيع؟|Redistribuer ?
Fixed loss after redeal|Pérdida al repartir|הפסד לאחר פריש|Потеря при пересдаче|الخسارة بعد التوزيع|Perte après redonne
All players must agree. A fresh deal doubles the fixed loss, up to each player’s stack.|Todos deben aceptar. El nuevo reparto duplica la pérdida fija hasta el límite de las fichas de cada jugador.|דרושה הסכמה של כל השחקנים. פריש מכפיל את ההפסד הקבוע עד לגובה הצ׳יפים של כל שחקן בשולחן.|Нужно согласие всех игроков. Пересдача удваивает фиксированный проигрыш в пределах фишек каждого игрока.|يجب أن يوافق الجميع. تتضاعف الخسارة الثابتة عند إعادة التوزيع بحد أقصى رصيد كل لاعب على الطاولة.|Tous les joueurs doivent accepter. La redonne double la perte fixe dans la limite des jetons de chacun.
Ready|Listo|מוכן|Готов|جاهز|Prêt
Cancel vote|Cancelar voto|ביטול הצבעה|Отменить|إلغاء التصويت|Annuler le vote
Back to table|Volver a la mesa|חזרה לשולחן|К столу|العودة للطاولة|Retour à la table
Decline|Rechazar|דחייה|Отказ|رفض|Refuser
Redeal|Repartir|פריש|Пересдать|إعادة التوزيع|Redonner
Keep hand|Conservar|לשמור על היד|Оставить|متابعة|Garder
Start vote|Votar|התחלת הצבעה|Голосовать|بدء التصويت|Lancer le vote
Another hand?|¿Otra mano?|עוד יד?|Ещё раз?|جولة أخرى؟|Encore une manche ?
Your stack|Tus fichas|הצ׳יפים שלך|Ваши фишки|رقائقك|Vos jetons
Your seat|Tu asiento|המקום שלך|Ваше место|مقعدك|Votre place
Next hand cost|Coste de la próxima mano|עלות היד הבאה|Цена раздачи|تكلفة الجولة التالية|Coût de la manche
Insufficient balance for another hand.|Saldo insuficiente para otra mano.|אין מספיק צ׳יפים ליד נוספת.|Недостаточно фишек для новой раздачи.|الرصيد لا يكفي لجولة أخرى.|Solde insuffisant pour rejouer.
Reconnecting…|Reconectando…|מתחבר מחדש…|Восстановление связи…|جارٍ إعادة الاتصال…|Reconnexion…
Refresh the table list.|Actualiza la lista de mesas.|יש לרענן את רשימת השולחנות.|Обновите список столов.|حدّث قائمة الطاولات.|Actualisez la liste des tables.
Wait for your turn|Espera tu turno|יש להמתין לתורך|Дождитесь своего хода|انتظر دورك|Attendez votre tour
Select tiles or drag them here.|Selecciona fichas o arrástralas aquí.|יש לבחור אבנים או לגרור אותן לכאן.|Выберите плитки или перетащите их сюда.|اختر قطعًا أو اسحبها إلى هنا.|Sélectionnez des tuiles ou glissez-les ici.
Choose a tile to discard.|Elige una ficha para descartar.|יש לבחור אבן להשלכה.|Выберите плитку для сброса.|اختر قطعة لرميها.|Choisissez une tuile à jeter.
Reset your changes before drawing.|Deshaz los cambios antes de robar.|יש לבטל שינויים לפני המשיכה.|Отмените изменения перед ходом.|تراجع عن التغييرات قبل السحب.|Annulez les modifications avant de piocher.
Vote|Votar|הצבעה|Голосовать|تصويت|Voter
Your turn|Tu turno|תורך|Ваш ход|دورك|À vous
Turn|Turno de|התור של|Ход|دور|Tour de
Winner|Ganador|המנצח|Победитель|الفائز|Gagnant
Stack|Fichas|צ׳יפים|Фишки|الرقائق|Jetons
Fee|Comisión|עמלה|Сбор|الرسوم|Frais
points|puntos|נקודות|очков|نقاط|points
Left table|Se fue|עזב את השולחן|Покинул стол|غادر الطاولة|A quitté la table
Previous groups|Grupos anteriores|קבוצות קודמות|Предыдущие группы|المجموعات السابقة|Groupes précédents
Next groups|Grupos siguientes|קבוצות הבאות|Следующие группы|المجموعات التالية|Groupes suivants
Scroll left|Desplazar a la izquierda|גלילה שמאלה|Прокрутить влево|تمرير لليسار|Défiler à gauche
Scroll right|Desplazar a la derecha|גלילה ימינה|Прокрутить вправо|تمرير لليمين|Défiler à droite
Please refresh the table.|Actualiza la mesa.|יש לרענן את השולחן.|Обновите стол.|حدّث الطاولة.|Actualisez la table.
Table unavailable|Mesa no disponible|השולחן אינו זמין|Стол недоступен|الطاولة غير متاحة|Table indisponible
Table unavailable. Returning to lobby.|Mesa no disponible. Volviendo a la sala.|השולחן אינו זמין. חוזרים ללובי.|Стол недоступен. Возврат в лобби.|الطاولة غير متاحة. عودة إلى الردهة.|Table indisponible. Retour au salon.
No reply. Check your table before retrying.|Sin respuesta. Revisa tu mesa antes de volver a intentarlo.|אין תגובה. בדקו את השולחן לפני ניסיון נוסף.|Нет ответа. Проверьте стол перед повторной попыткой.|لا استجابة. تحقّق من الطاولة قبل المحاولة مجددًا.|Aucune réponse. Vérifiez votre table avant de réessayer.
The table changed. Check your seat before continuing.|La mesa cambió. Revisa tu asiento antes de continuar.|השולחן השתנה. בדקו את מקומכם לפני ההמשך.|Стол изменился. Проверьте своё место перед продолжением.|تغيّرت الطاولة. تحقّق من مقعدك قبل المتابعة.|La table a changé. Vérifiez votre place avant de continuer.
Open with 30 points from your own rack first.|Abre primero con 30 puntos de tus propias fichas.|יש לפתוח תחילה עם 30 נקודות מהאבנים שלכם.|Сначала выложите свои плитки на 30 очков.|ابدأ بـ30 نقطة من قطعك الخاصة.|Ouvrez d’abord avec 30 points de votre chevalet.
Open with your own tiles first.|Abre primero con tus propias fichas.|יש לפתוח עם האבנים שלכם בלבד.|Сначала выложите свои плитки.|ابدأ بقطعك الخاصة أولًا.|Ouvrez d’abord avec vos propres tuiles.
Board tiles must stay on the table.|Las fichas de la mesa deben quedarse en ella.|אבנים שעל השולחן חייבות להישאר עליו.|Плитки со стола должны остаться на нём.|يجب أن تبقى قطع الطاولة عليها.|Les tuiles déjà posées doivent rester sur la table.
Joker|Comodín|ג׳וקר|Джокер|جوكر|Joker"""


# The public rules contain a single emphasis tag, used for the two sort buttons.
_HELP = """Empieza con 14 fichas. Una escalera reúne al menos 3 números consecutivos del mismo color. Un grupo contiene 3 o 4 fichas del mismo número y de distintos colores.|מתחילים עם 14 אבנים. רצף מורכב מ־3 מספרים עוקבים או יותר באותו צבע. קבוצה מורכבת מ־3 או 4 אבנים עם אותו מספר בצבעים שונים.|В начале у вас 14 плиток. Ряд состоит из 3 или более последовательных чисел одного цвета. Группа состоит из 3 или 4 одинаковых чисел разных цветов.|تبدأ بـ14 قطعة. التسلسل هو 3 أرقام متتالية أو أكثر من اللون نفسه. المجموعة هي 3 أو 4 قطع تحمل الرقم نفسه بألوان مختلفة.|Commencez avec 14 tuiles. Une suite comprend au moins 3 nombres consécutifs de même couleur. Un groupe réunit 3 ou 4 nombres identiques de couleurs différentes.
El comodín sustituye a una ficha. El 1 puede iniciar una escalera o ir después del 13, pero nunca entre el 13 y el 2.|ג׳וקר יכול למלא מקום של אבן חסרה. הספרה 1 יכולה לפתוח רצף או לבוא אחרי 13. אי אפשר למקם אותה בין 13 ל־2.|Джокер заменяет недостающую плитку. Единица может начинать ряд или идти после 13. Ставить её между 13 и 2 нельзя.|يحلّ الجوكر محل القطعة الناقصة. يمكن أن يبدأ التسلسل بالرقم 1 أو أن يأتي بعد 13، ولا يمكن وضعه بين 13 و2.|Le joker remplace une tuile manquante. Le 1 peut commencer une suite ou suivre le 13, mais il ne peut pas se placer entre le 13 et le 2.
Pulsa <b>789</b> para ordenar por escaleras o <b>777</b> para juntar números iguales. Mantén pulsada una ficha para mover todo el grupo o arrástrala para moverla sola.|לחצו על <b>789</b> לסידור לפי רצפים, או על <b>777</b> לקיבוץ מספרים זהים. לחיצה ממושכת על אבן תזיז את כל הקבוצה. אפשר לגרור אבן בודדת כדי לשנות את הסדר.|Нажмите <b>789</b>, чтобы собрать ряды, или <b>777</b>, чтобы сгруппировать одинаковые числа. Удерживайте плитку, чтобы переместить всю группу, или перетащите одну плитку.|اضغط <b>789</b> للترتيب حسب التسلسلات أو <b>777</b> لجمع الأرقام المتطابقة. اضغط مطوّلًا على قطعة لتحريك المجموعة كلها أو اسحب قطعة واحدة لتغيير مكانها.|Touchez <b>789</b> pour trier par suites ou <b>777</b> pour regrouper les nombres identiques. Un appui long déplace tout le groupe. Faites glisser une seule tuile pour réorganiser votre jeu.
Roba y descarta|משיכה והשלכה|Возьмите и сбросьте|السحب ثم الرمي|Piocher puis jeter
Toma una ficha del mazo o la última descartada. Conserva los grupos en tu soporte. Para descartar una ficha, tócala o arrástrala al descarte.|קחו אבן מהקופה או את האבן העליונה מערימת ההשלכה. שמרו את הקבוצות אצלכם. כדי להשליך אבן, לחצו עליה או גררו אותה לערימת ההשלכה.|Возьмите плитку из стопки или верхнюю из сброса. Держите группы у себя. Для сброса нажмите на плитку или перетащите её в сброс.|اسحب قطعة من الكومة أو خذ آخر قطعة مرمية. احتفظ بالمجموعات على حاملك. اضغط على قطعة لرميها أو اسحبها إلى كومة الرمي.|Prenez une tuile dans la pioche ou sur la défausse. Gardez vos groupes sur votre chevalet. Touchez une tuile pour la jeter ou faites-la glisser sur la défausse.
Cerrar|סגירה|Завершение|الإنهاء|Terminer
Si al robar 14 fichas forman grupos, la ficha sobrante se descarta automáticamente. Cada rival paga la entrada hasta el límite de sus fichas.|אם אחרי המשיכה 14 אבנים יוצרות קבוצות, האבן הנותרת תושלך אוטומטית. כל יריב ישלם את סכום הכניסה עד לגובה הצ׳יפים שלו בשולחן.|Если после взятия 14 плиток образуют группы, последняя плитка сбрасывается автоматически. Каждый соперник платит взнос в пределах своих фишек.|إذا شكّلت 14 قطعة مجموعات بعد السحب، تُرمى القطعة الأخيرة تلقائيًا. يدفع كل خصم مبلغ الدخول بحد أقصى رصيده على الطاولة.|Si 14 tuiles forment des groupes après la pioche, la dernière est défaussée automatiquement. Chaque adversaire paie le droit d’entrée dans la limite de ses jetons.
Nuevo reparto|פריש|Пересдача|إعادة التوزيع|Nouvelle donne
Si todos aceptan volver a repartir, se duplica la pérdida fija de esta mano. Nadie pierde más fichas de las que tiene en la mesa.|אם כולם מסכימים לחלוקה חדשה, ההפסד הקבוע מוכפל ביד הזו. אי אפשר להפסיד יותר ממספר הצ׳יפים שיש לכל שחקן בשולחן.|Если все согласны на пересдачу, фиксированный проигрыш в этой раздаче удваивается. Никто не потеряет больше своих фишек за столом.|إذا وافق الجميع على إعادة التوزيع، تتضاعف الخسارة الثابتة لهذه الجولة. لا يخسر أي لاعب أكثر من رصيده على الطاولة.|Si tout le monde accepte une nouvelle donne, la perte fixe double pour cette manche. Nul ne perd plus que les jetons dont il dispose à la table.
Abre con 30 puntos|פתיחה עם 30 נקודות|Открытие с 30 очков|الافتتاح بـ30 نقطة|Ouvrir avec 30 points
Coloca uno o más grupos que sumen al menos 30 puntos usando solo tus fichas. No cambies los grupos de la mesa hasta abrir.|הניחו קבוצה אחת או יותר בשווי כולל של 30 נקודות לפחות, מהאבנים שלכם בלבד. עד הפתיחה אין לשנות קבוצות שעל השולחן.|Выложите одну или несколько групп на сумму не менее 30 очков только из своих плиток. До открытия не меняйте группы на столе.|ضع مجموعة أو أكثر بمجموع 30 نقطة على الأقل من قطعك وحدها. لا تغيّر مجموعات الطاولة قبل الافتتاح.|Posez un ou plusieurs groupes totalisant au moins 30 points avec vos propres tuiles. Ne touchez pas aux groupes déjà posés avant d’avoir ouvert.
Jugar en la mesa|משחק על השולחן|Игра на столе|اللعب على الطاولة|Jouer sur la table
Tras abrir, añade al menos una ficha tuya. Puedes reorganizar la mesa si todas las fichas quedan en grupos válidos. Roba del mazo para pasar.|לאחר הפתיחה יש להוסיף לפחות אבן אחת משלכם. אפשר לסדר מחדש את האבנים שעל השולחן כל עוד כולן בקבוצות תקינות. כדי להעביר תור משכו אבן מהקופה.|После открытия добавьте хотя бы одну свою плитку. Можно перестраивать группы, если все плитки остаются в допустимых группах. Чтобы пропустить ход, возьмите плитку из стопки.|بعد الافتتاح، أضف قطعة واحدة على الأقل من قطعك. يمكنك إعادة ترتيب الطاولة إذا بقيت كل القطع ضمن مجموعات صالحة. اسحب من الكومة لتمرير الدور.|Après l’ouverture, ajoutez au moins une de vos tuiles. Vous pouvez réorganiser la table si chaque tuile reste dans un groupe valide. Piochez pour passer votre tour.
Vacía tu soporte|סיום המשחק|Выложите все плитки|إنهاء كل القطع|Vider son chevalet
Los rivales pagan por las fichas que les queden, hasta el límite de sus fichas de juego. Cada número suma su valor y el comodín vale 30.|היריבים משלמים על האבנים שנותרו להם, עד לגובה הצ׳יפים שלהם בשולחן. כל אבן שווה למספר שעליה. ג׳וקר שווה 30 נקודות.|Соперники платят за оставшиеся плитки в пределах своих фишек. Плитка стоит столько очков, сколько на ней указано. Джокер стоит 30.|يدفع الخصوم مقابل القطع المتبقية لديهم بحد أقصى رصيدهم على الطاولة. تُحسب كل قطعة بقيمة رقمها ويُحسب الجوكر بـ30 نقطة.|Les adversaires paient pour les tuiles restantes dans la limite de leurs jetons. Chaque tuile vaut le nombre indiqué. Un joker vaut 30 points."""


def patch_rummy(html: str) -> str:
    labels = {}
    for line in _LABELS.splitlines():
        key, *values = line.split('|')
        assert len(values) == 5 and key not in labels
        assert all(x and not any(c in x for c in '<>&"') for x in values)
        labels[key] = values

    lead, sep, body = html.partition('const app=$(\'#app\'), overlay=$(\'#over\'), side=$(\'#side\');')
    assert sep and html.count(sep)==1 and '<html lang="en">' in lead
    # Translating only known capitalized UI literals avoids touching action names,
    # option values, player data, DOM IDs, CSS classes or protocol data.
    def swap(old, new, count=1):
        nonlocal body
        assert body.count(old)==count, (old, body.count(old), count)
        body=body.replace(old,new)

    swap("showStaff()?'':'Tables may include computer-controlled players.'",
         "world?'Computer-controlled players may also take part at some tables in the international game.':''")
    swap("+' wins':'Draw'", "+' wins':'Tie'")
    swap("+' won':'Draw'", "+' won':'Tie'")
    keep_status="label=own?'Return':q.phase==='waiting'?'Waiting':q.phase==='playing'?'LIVE':'Results'"
    swap(keep_status,'label=/*rowStatus*/null')
    keys=[key for key in labels if key[0].isupper() and key not in ('Closed','Open')]
    body=re.sub("'(?:"+"|".join(map(re.escape,keys))+")'",lambda m:"rl518("+m[0]+")",body)
    swap('label=/*rowStatus*/null',keep_status)
    swap('class="rStatus ${label}"><i></i>${label}', 'class="rStatus ${label}"><i></i>${rl518(label)}')
    for key in ['Sort tables','Table groups','Dismiss','Message','Message the table']:
        swap('="'+key+'"','="${rl518(\''+key+'\')}"')
    for key in ['Seats','Buy-in (Chips)','Stock','Waiting for players','No messages yet']:
        swap('>'+key+'<',">${rl518('"+key+"')}<",2 if key=='Seats' else 1)
    swap('}No open tables</div>',"}${rl518('No open tables')}</div>")
    swap("'Closed · '+f(c.buyIn):'Open · '+f(c.stakes)", "rl518('Closed')+' · '+f(c.buyIn):rl518('Open')+' · '+f(c.stakes)")
    swap("' / point'", "' '+rl518('/ point')",2)
    swap("+' chips · '+c.seats+' seats'", "+' '+rl518('chips')+' · '+c.seats+' '+rl518('seats')")
    swap("${closed()?'CLOSED':'OPEN'} RUMMY", "${rl518(closed()?'Closed Rummy':'Open Rummy').toUpperCase()}")
    swap("${f(room.cfg.buyIn)} chips · ${closed()?room.cfg.seats+' seats':how(room.cfg)}", "${f(room.cfg.buyIn)} ${rl518('chips')} · ${closed()?room.cfg.seats+' '+rl518('seats'):how(room.cfg)}")
    swap("${closed()?'Closed':'Open'} Rummy", "${rl518(closed()?'Closed Rummy':'Open Rummy')}")
    swap("${mode}</span> Rummy","${rl518(mode)}</span> Rummy")
    swap("(v==='closed'?'Closed':'Open')","rl518(v==='closed'?'Closed':'Open')",2)
    swap('>Open seat</div>',">${rl518('Open seat')}</div>")
    swap("'Opening <b>'","rl518('Opening')+' <b>'")
    swap("'Join · '", "rl518('Join')+' · '")
    swap('>Join · <bdi>',">${rl518('Join')} · <bdi>")
    swap('>Buy-in${ppMoney(c.buyIn)}',">${rl518('Buy-in')}${ppMoney(c.buyIn)}")
    swap('>Buy-in ${cash(room.cfg.buyIn)}',">${rl518('Buy-in')} ${cash(room.cfg.buyIn)}")
    swap("${world?'WORLD':'Club'} balance","${rl518(world?'WORLD balance':'Club balance')}")
    swap('} seated<',"} ${rl518('seated')}<")
    swap('} seated${showStaff()',"} ${rl518('seated')}${showStaff()")
    swap("'Show hands '+", "rl518('Show hands')+' '+")
    swap('"Cash out"', "rl518('Cash out')")
    swap('>Play again · <b',">${rl518('Play again')} · <b")
    swap("'Play · '+f(total)", "rl518('Play')+' · '+f(total)")
    swap("' Watching'", "' '+rl518('Watching')")
    swap("'Sort '+m", "rl518('Sort')+' '+m")
    swap("'Vote · <span", "rl518('Vote')+' · <span")
    swap("'Your turn · '", "rl518('Your turn')+' · '")
    swap("${other}’s turn","${rl518('Turn')} <bdi>${other}</bdi>")
    swap("esc(w.name)+' wins'", "rl518('Winner')+' · <bdi>'+esc(w.name)+'</bdi>'")
    swap("ppLabel(winner)+' won'","rl518('Winner')+' · '+ppLabel(winner)")
    swap("+' ready'","+' '+rl518('Ready')")
    swap("'Redeal '+room.freshResult","rl518('Redeal')+' '+room.freshResult")
    swap(">Stack ${f(result.stack)}",">${rl518('Stack')} ${f(result.stack)}")
    swap("+' points</span>'","+' '+rl518('points')+'</span>'")
    swap("'<span>Fee '","'<span>'+rl518('Fee')+' '")
    swap("'Time bank · '+room.timeLeftUses+' uses left'", "rl518('Time bank')+' × '+room.timeLeftUses")
    help_block=body.split('function ppHelp(m){',1)[1].split('${offline?',1)[0]
    snippets=re.findall(r'<(p|h3)>(.*?)</\1>',help_block)
    assert len(snippets)==len(_HELP.splitlines())==15
    for (tag,original),row in zip(snippets,_HELP.splitlines()):
        options=row.split('|')
        assert len(options)==5
        assert all(not re.search(r'[<>&"]',s.replace('<b>','').replace('</b>','')) for s in options)
        labels[original]=options
        swap('<'+tag+'>'+original+'</'+tag+'>','<'+tag+'>${rl518('+json.dumps(original)+')}</'+tag+'>')
    # The game table stays LTR. Only prose and UI labels follow text direction.
    css = """
html:is(:lang(he),:lang(ar)) :is(.pp-note,.pp-help p,.pp-help h3,.rSort h2,.rSort select,.prompt,#hint,.pp-row>span,.pp-funds span){direction:rtl;letter-spacing:normal}
html:not(:lang(en)) .filters button:not(.clear){min-width:0;white-space:normal;line-height:1.15}
html:not(:lang(en)) .rrText strong{font-size:clamp(11px,3.35cqw,18px)}
html:not(:lang(en)) .rrMeta small{font-size:clamp(9px,2.7cqw,14px)}
html:not(:lang(en)) .pp-details dt{white-space:normal;line-height:1.14;overflow-wrap:anywhere}
html:not(:lang(en)) .pp-info .pp-actions button{white-space:normal;line-height:1.2;min-width:0;font-size:clamp(12px,3.9cqw,17px)}
"""
    assert lead.count('</style>')==1
    lead=lead.replace('</style>',css+'</style>')
    table=json.dumps(labels,ensure_ascii=False,separators=(',',':'))
    js="""\nconst rl518=(()=>{
 const index=['es','he','ru','ar','fr'].indexOf(document.documentElement.lang);
 const words="""+table+""";
 return key=>words[key]?.[index]??key;
})();\n"""
    result=lead+sep+js+body
    for term in ["const showStaff=()=>user?.canSeeAutomation===true;", "if(data.canSeeAutomation!==true)data=publicView(data);", "const canFund=()=>canManage()&&user.canFundBots===true;", 'world?rl518(\'Computer-controlled players', 'data-do="${esc(act)}"', "connect-src 'none'", 'parent.postMessage', 'const offline=false;']:
        assert term in result, term
    assert result.count('parent.postMessage')==html.count('parent.postMessage')
    return result
