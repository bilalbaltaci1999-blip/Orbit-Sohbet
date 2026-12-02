# ORBIT Firestore Veri ve Güvenlik Spesifikasyonu

## Değişmezler (Invariants)
1. **Varsayılan Red (Master Gate)**: Tanımsız her yol (`/{document=**}`) tüm okuma ve yazmalara kapalıdır.
2. **Anonim Giriş Yasak**: Tüm işlemler `request.auth != null && request.auth.uid != null && request.auth.token.firebase.sign_in_provider != 'anonymous'` koşulunu gerektirir. `/test/connection` bile yalnızca giriş yapmış kullanıcılara açıktır.
3. **PII İzolasyonu (Split Collection)**: `/users/{userId}` belgesinde `email` veya hassas kişisel veri tutulmaz; temel profil alanları giriş yapmış kullanıcılar tarafından `get` ile okunabilir. `email` ve `authProvider` yalnızca belge sahibine açık `/users/{userId}/private/account` belgesinde saklanır.
4. **Sunucu ve Kanal Sahipliği**: `/servers/{serverId}` ve `/servers/{serverId}/channels/{channelId}` yalnızca sunucu üyeleri (`ownerId == uid || uid in memberIds`) tarafından okunabilir; yalnızca `ownerId` tarafından güncellenebilir ve soft-delete edilebilir. `ownerId` ve `createdAt` değiştirilemez.
5. **Mesaj Yetkilendirmesi**: `/servers/{serverId}/channels/{channelId}/messages/{messageId}` yalnızca sunucu üyeleri tarafından okunup oluşturulabilir; yalnızca `authorId == uid` olan yazar tarafından düzenlenebilir veya soft-delete (`deleted: true, deletedAt, deletedBy, content: ''`) yapılabilir.
6. **Gerçek Silme Yok (`allow delete: if false`)**: Tüm koleksiyonlarda ve alt koleksiyonlarda fiziksel silme (`delete`) tamamen engellenmiştir; tüm silme akışları soft delete kullanır.
7. **Sıkı Şema ve Zaman Damgası Bütünlüğü**: Her yazma işlemi `hasAll`, `hasOnly`, `affectedKeys().hasOnly()`, `isValidId()`, dizi/metin boyut sınırları ve `updatedAt == request.time` kurallarını zorunlu kılar.

## Doğrulama Matrisi (Geçersiz Yükler)
1. Giriş yapmamış veya anonim kullanıcının `/test/connection`, `/users/{uid}` veya `/servers/{id}` okuması -> REDDEDİLİR
2. Başka bir kullanıcının `/users/{uid}/private/account`, `ownedServers`, `preferences`, `workspaceMeta` veya `readCursors` belgesini okuması/listelemesi -> REDDEDİLİR
3. Üye olmayan kullanıcının `/servers/{id}` veya alt kanallar/mesajlar okuması -> REDDEDİLİR
4. Sahip olmayan bir üyenin `/servers/{id}` adını, `ownerId` alanını veya `memberIds` listesini güncellemesi -> REDDEDİLİR
5. Mesaj yazarı olmayan bir kullanıcının mesajı düzenlemesi veya soft-delete etmesi -> REDDEDİLİR
6. Herhangi bir koleksiyonda fiziksel `deleteDoc` çağrısı -> REDDEDİLİR (`allow delete: if false`)
7. `/users/{uid}` belgesine `email` gibi ek/yasaklı gölge alan eklenmesi -> REDDEDİLİR (`keys().hasOnly(...)`)
8. `deleted: true` olarak işaretlenmiş bir belgenin izinsiz alanlarının değiştirilmesi -> REDDEDİLİR
9. İzin verilen sınırları aşan metin (`name > 50`, `content > 2000`) veya liste (`memberIds > 500`, `channels > 100`) -> REDDEDİLİR
10. Sahte `createdAt` veya `request.time` ile uyuşmayan `updatedAt` -> REDDEDİLİR
11. Kendi `uid` değerinden farklı `authorId` / `ownerId` / `deletedBy` gönderilmesi -> REDDEDİLİR
12. Liste sorgularında `resource.data` kısıtlaması olmadan toplu tarama yapılması -> REDDEDİLİR
