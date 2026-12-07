#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Data.Xml.Dom.h>
#include <winrt/Windows.UI.Notifications.h>
#include <unordered_map>
#include <string>
#include <cstdint>
using namespace winrt;
using namespace Windows::UI::Notifications;
using namespace Windows::Data::Xml::Dom;
struct NativeAlarm { const wchar_t* id; int64_t at; const wchar_t* title; const wchar_t* body; };
static Windows::Foundation::DateTime delivery(int64_t at){
 return Windows::Foundation::DateTime{winrt::clock::duration{(at+11644473600000LL)*10000LL}};
}
extern "C" int moneybox_sync_toasts(const NativeAlarm* rows,size_t count,int* stage) noexcept {
 *stage=1;
 try {winrt::init_apartment(winrt::apartment_type::multi_threaded);}
 catch(const winrt::hresult_error& e){return e.code().value;}
 catch(...){return E_FAIL;}
 int result=0;
 try{
  *stage=2;auto notifier=ToastNotificationManager::CreateToastNotifier(L"ir.speedbox.accounting");
  *stage=3;std::unordered_map<std::wstring,const NativeAlarm*> desired;
  for(size_t i=0;i<count;i++)desired.emplace(rows[i].id,&rows[i]);
  auto existing=notifier.GetScheduledToastNotifications();
  // The returned vector is a snapshot. Compare IDs and delivery time.
  for(auto const& toast:existing){
   auto id=std::wstring(toast.Id().c_str());
   if(id.rfind(L"mbr-",0)!=0)continue;
   auto it=desired.find(id);
   if(it==desired.end()||toast.DeliveryTime()!=delivery(it->second->at))notifier.RemoveFromSchedule(toast);
   else desired.erase(it);
  }
  *stage=4;if(count&&notifier.Setting()!=NotificationSetting::Enabled)winrt::throw_hresult(E_ACCESSDENIED);
  *stage=5;for(auto const& pair:desired){
   const auto& a=*pair.second;auto at=delivery(a.at);if(at<=winrt::clock::now())continue;
   XmlDocument xml;xml.LoadXml(L"<toast><visual><binding template='ToastGeneric'><text/><text/></binding></visual></toast>");
   auto nodes=xml.GetElementsByTagName(L"text");
   nodes.Item(0).AppendChild(xml.CreateTextNode(a.title));
   nodes.Item(1).AppendChild(xml.CreateTextNode(a.body));
   auto toast=ScheduledToastNotification(xml,at);toast.Id(a.id);notifier.AddToSchedule(toast);
  }
 }catch(const winrt::hresult_error& e){result=e.code().value;}catch(...){result=E_FAIL;}
 winrt::uninit_apartment();return result;
}
