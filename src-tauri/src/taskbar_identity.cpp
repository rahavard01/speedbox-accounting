// Match the existing Tauri NSIS shortcut AppUserModelID (bundle identifier).
// MONEYBOX has one stable installed executable; OTA updates its UI, not its path.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <shobjidl.h>
#include <shellapi.h>
#include <propsys.h>
#include <propvarutil.h>
#include <string>
#include <vector>

namespace {
constexpr wchar_t kAppId[] = L"ir.speedbox.accounting";
constexpr wchar_t kName[] = L"MONEYBOX";
constexpr GUID kAppModel = {0x9f4c2855, 0x9f79, 0x4b39,
    {0xa8, 0xd0, 0xe1, 0xd4, 0x2d, 0xe1, 0xd5, 0xf3}};
constexpr PROPERTYKEY kRelaunch = {kAppModel, 2};
constexpr PROPERTYKEY kIcon = {kAppModel, 3};
constexpr PROPERTYKEY kDisplayName = {kAppModel, 4};
constexpr PROPERTYKEY kWindowId = {kAppModel, 5};

std::wstring ExecutablePath() {
    std::vector<wchar_t> path(32768);
    const DWORD launcher_size = GetEnvironmentVariableW(L"MONEYBOX_LAUNCHER_EXE", path.data(), static_cast<DWORD>(path.size()));
    if (launcher_size > 0 && launcher_size < path.size()) {
        const DWORD attributes = GetFileAttributesW(path.data());
        if (attributes != INVALID_FILE_ATTRIBUTES && !(attributes & FILE_ATTRIBUTE_DIRECTORY)) {
            return std::wstring(path.data(), launcher_size);
        }
    }
    const DWORD size = GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
    if (size == 0 || size >= path.size()) return {};
    return std::wstring(path.data(), size);
}

HRESULT WriteString(IPropertyStore* store, const PROPERTYKEY& key, const std::wstring& text) {
    PROPVARIANT value;
    PropVariantInit(&value);
    HRESULT hr = InitPropVariantFromString(text.c_str(), &value);
    if (SUCCEEDED(hr)) hr = store->SetValue(key, value);
    PropVariantClear(&value);
    return hr;
}

bool ReadStringEquals(IPropertyStore* store, const PROPERTYKEY& key, const std::wstring& expected) {
    PROPVARIANT value;
    PropVariantInit(&value);
    const HRESULT hr = store->GetValue(key, &value);
    const bool matches = SUCCEEDED(hr) && value.vt == VT_LPWSTR &&
                         value.pwszVal && expected == value.pwszVal;
    PropVariantClear(&value);
    return matches;
}

HRESULT ApplyWindowIdentity(HWND hwnd) {
    const auto exe = ExecutablePath();
    if (!hwnd || exe.empty()) return E_INVALIDARG;
    IPropertyStore* store = nullptr;
    HRESULT hr = SHGetPropertyStoreForWindow(hwnd, IID_PPV_ARGS(&store));
    if (FAILED(hr)) return hr;
    // Set relaunch metadata before the explicit window AppID.
    hr = WriteString(store, kRelaunch, L"\"" + exe + L"\"");
    if (SUCCEEDED(hr)) hr = WriteString(store, kDisplayName, kName);
    if (SUCCEEDED(hr)) hr = WriteString(store, kIcon, exe + L",0");
    if (SUCCEEDED(hr)) hr = WriteString(store, kWindowId, kAppId);
    // Window property stores do not require Commit.
    store->Release();
    return hr;
}
} // namespace

extern "C" int moneybox_set_process_identity() {
    return static_cast<int>(SetCurrentProcessExplicitAppUserModelID(kAppId));
}
extern "C" int moneybox_set_window_identity(void* handle) {
    const HRESULT init = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    if (FAILED(init) && init != RPC_E_CHANGED_MODE) return static_cast<int>(init);
    const HRESULT result = ApplyWindowIdentity(static_cast<HWND>(handle));
    if (SUCCEEDED(init)) CoUninitialize();
    return static_cast<int>(result);
}

extern "C" int moneybox_check_taskbar_identity() {
    // Same functions as normal startup, but no WebView or accounting data access.
    if (moneybox_set_process_identity() != 0) return 21;
    PWSTR process_id = nullptr;
    const HRESULT id_hr = GetCurrentProcessExplicitAppUserModelID(&process_id);
    const bool id_ok = SUCCEEDED(id_hr) && process_id && std::wstring(process_id) == kAppId;
    CoTaskMemFree(process_id);
    if (!id_ok) return 22;
    const HRESULT init = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    if (FAILED(init)) return 23;
    HWND hwnd = CreateWindowExW(0, L"STATIC", L"MONEYBOX taskbar check",
        WS_OVERLAPPEDWINDOW, 0, 0, 100, 100, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
    if (!hwnd) { CoUninitialize(); return 24; }
    bool ok = moneybox_set_window_identity(hwnd) == 0;
    IPropertyStore* store = nullptr;
    if (ok && SUCCEEDED(SHGetPropertyStoreForWindow(hwnd, IID_PPV_ARGS(&store)))) {
        const auto exe = ExecutablePath();
        ok = !exe.empty() &&
             ReadStringEquals(store, kRelaunch, L"\"" + exe + L"\"") &&
             ReadStringEquals(store, kDisplayName, kName) &&
             ReadStringEquals(store, kIcon, exe + L",0") &&
             ReadStringEquals(store, kWindowId, kAppId);
        store->Release();
    } else { ok = false; }
    DestroyWindow(hwnd);
    CoUninitialize();
    return ok ? 0 : 25;
}
