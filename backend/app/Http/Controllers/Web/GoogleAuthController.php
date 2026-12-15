<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\CustomerSocialAccount;
use App\Services\CartCalculator;
use Database\Seeders\OwnerAddressBookSeeder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Throwable;

class GoogleAuthController extends Controller
{
    public function status(): JsonResponse
    {
        $configured = ! empty(config('services.google.client_id'))
            && ! empty(config('services.google.client_secret'))
            && ! str_contains((string) config('services.google.client_id'), 'your-google-client-id');

        return response()->json([
            'data' => [
                'configured' => $configured,
            ],
        ]);
    }

    public function redirect(Request $request): RedirectResponse
    {
        if (empty(config('services.google.client_id')) || empty(config('services.google.client_secret'))) {
            return redirect('/login?oauth_error=not_configured');
        }

        $intended = (string) $request->query('redirect', '/account');
        if (! str_starts_with($intended, '/') || str_starts_with($intended, '//') || str_starts_with($intended, '/admin')) {
            $intended = '/account';
        }
        $request->session()->put('google_intended_redirect', $intended);

        if ($request->query('mode') === 'link' && Auth::guard('web')->check()) {
            $request->session()->put('google_link_customer_id', Auth::guard('web')->id());
        } else {
            $request->session()->forget('google_link_customer_id');
        }

        return Socialite::driver('google')
            ->scopes(['openid', 'email', 'profile'])
            ->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        if (empty(config('services.google.client_id')) || empty(config('services.google.client_secret'))) {
            return redirect('/login?oauth_error=not_configured');
        }

        try {
            // Standard server-side authorization-code exchange with OAuth state verification (no stateless())
            $googleUser = Socialite::driver('google')->user();
        } catch (InvalidStateException $e) {
            Log::warning('Google OAuth state mismatch', ['error' => $e->getMessage()]);
            return redirect('/login?oauth_error=invalid_state');
        } catch (Throwable $e) {
            Log::warning('Google OAuth callback failed', ['error' => $e->getMessage()]);
            return redirect('/login?oauth_error=oauth_failed');
        }

        $raw = method_exists($googleUser, 'getRaw') ? $googleUser->getRaw() : ($googleUser->user ?? []);
        $googleSub = trim((string) ($raw['sub'] ?? $googleUser->getId() ?? ''));
        $email = strtolower(trim((string) $googleUser->getEmail()));
        $emailVerified = ($raw['email_verified'] ?? $raw['verified_email'] ?? false) === true;

        if ($googleSub === '' || $email === '' || ! $emailVerified) {
            return redirect('/login?oauth_error=email_unverified');
        }

        $name = trim((string) ($googleUser->getName() ?: 'Yoginee Customer'));
        $avatar = $googleUser->getAvatar();
        $oldSessionId = $request->session()->getId();
        $intended = $request->session()->pull('google_intended_redirect', '/account');
        if (! str_starts_with((string) $intended, '/') || str_starts_with((string) $intended, '//') || str_starts_with((string) $intended, '/admin')) {
            $intended = '/account';
        }

        // 1. Check returning Google customer by verified Google subject ID (sub)
        $social = CustomerSocialAccount::where('provider', 'google')
            ->where('provider_user_id', $googleSub)
            ->first();

        $customer = $social?->customer ?? Customer::where('google_id', $googleSub)->first();

        if ($customer) {
            if ($customer->status !== 'active') {
                return redirect('/login?oauth_error=account_suspended');
            }

            DB::transaction(function () use ($customer, $googleSub, $email, $avatar, $social): void {
                if (! $customer->google_id) {
                    $customer->google_id = $googleSub;
                }
                if (! $customer->email_verified_at) {
                    $customer->email_verified_at = now();
                }
                if ($avatar && ! $customer->avatar_url) {
                    $customer->avatar_url = $avatar;
                }
                $customer->save();

                if (! $social) {
                    $social = new CustomerSocialAccount([
                        'provider' => 'google',
                        'provider_email' => $email,
                        'email_verified' => true,
                        'avatar_url' => $avatar,
                    ]);
                    $social->customer_id = $customer->id;
                    $social->provider_user_id = $googleSub;
                    $social->save();
                }
            });

            Auth::guard('web')->login($customer);
            $request->session()->regenerate();
            CartCalculator::mergeGuestCartIntoCustomer($oldSessionId, $customer);
            OwnerAddressBookSeeder::seedForOwnerIfEligible($customer);

            return redirect($intended);
        }

        // 2. Explicit account-linking initiated from an authenticated customer session
        $explicitLinkCustomerId = $request->session()->pull('google_link_customer_id');
        if ($explicitLinkCustomerId && Auth::guard('web')->id() === $explicitLinkCustomerId) {
            /** @var Customer $currentCustomer */
            $currentCustomer = Auth::guard('web')->user();
            if ($currentCustomer->email !== $email) {
                return redirect('/account?oauth_error=email_mismatch');
            }

            DB::transaction(function () use ($currentCustomer, $googleSub, $email, $avatar): void {
                $currentCustomer->google_id = $googleSub;
                if (! $currentCustomer->email_verified_at) {
                    $currentCustomer->email_verified_at = now();
                }
                if ($avatar && ! $currentCustomer->avatar_url) {
                    $currentCustomer->avatar_url = $avatar;
                }
                $currentCustomer->save();

                $social = new CustomerSocialAccount([
                    'provider' => 'google',
                    'provider_email' => $email,
                    'email_verified' => true,
                    'avatar_url' => $avatar,
                ]);
                $social->customer_id = $currentCustomer->id;
                $social->provider_user_id = $googleSub;
                $social->save();
            });

            return redirect('/account?linked=1');
        }

        // 3. Unified sign-in / sign-up by verified Google email: match & sign into existing customer without duplicates
        $existingByEmail = Customer::whereRaw('LOWER(email) = ?', [$email])->first();
        if ($existingByEmail) {
            if ($existingByEmail->status !== 'active') {
                return redirect('/login?oauth_error=account_suspended');
            }

            $request->session()->forget('pending_google_link');

            DB::transaction(function () use ($existingByEmail, $googleSub, $email, $avatar): void {
                if (! $existingByEmail->google_id) {
                    $existingByEmail->google_id = $googleSub;
                }
                if (! $existingByEmail->email_verified_at) {
                    $existingByEmail->email_verified_at = now();
                }
                if ($avatar && ! $existingByEmail->avatar_url) {
                    $existingByEmail->avatar_url = $avatar;
                }
                $existingByEmail->save();

                $alreadyLinked = CustomerSocialAccount::where('provider', 'google')
                    ->where('provider_user_id', $googleSub)
                    ->exists();

                if (! $alreadyLinked) {
                    $social = new CustomerSocialAccount([
                        'provider' => 'google',
                        'provider_email' => $email,
                        'email_verified' => true,
                        'avatar_url' => $avatar,
                    ]);
                    $social->customer_id = $existingByEmail->id;
                    $social->provider_user_id = $googleSub;
                    $social->save();
                }
            });

            Auth::guard('web')->login($existingByEmail);
            $request->session()->regenerate();
            CartCalculator::mergeGuestCartIntoCustomer($oldSessionId, $existingByEmail);
            OwnerAddressBookSeeder::seedForOwnerIfEligible($existingByEmail);

            return redirect($intended);
        }

        // 4. First-time Google customer registration (CUSTOMER account only, never admin)
        $newCustomer = DB::transaction(function () use ($name, $email, $googleSub, $avatar): Customer {
            $customer = Customer::create([
                'name' => $name,
                'email' => $email,
                'phone' => null,
                'password' => null,
                'avatar_url' => $avatar,
            ]);
            $customer->google_id = $googleSub;
            $customer->email_verified_at = now();
            $customer->status = 'active';
            $customer->save();

            $social = new CustomerSocialAccount([
                'provider' => 'google',
                'provider_email' => $email,
                'email_verified' => true,
                'avatar_url' => $avatar,
            ]);
            $social->customer_id = $customer->id;
            $social->provider_user_id = $googleSub;
            $social->save();

            return $customer;
        });

        Auth::guard('web')->login($newCustomer);
        $request->session()->regenerate();
        CartCalculator::mergeGuestCartIntoCustomer($oldSessionId, $newCustomer);
        OwnerAddressBookSeeder::seedForOwnerIfEligible($newCustomer);

        $target = empty($newCustomer->phone)
            ? '/account?complete_profile=1&next='.urlencode($intended)
            : $intended;

        return redirect($target);
    }

    public function pendingLink(Request $request): JsonResponse
    {
        $pending = $request->session()->get('pending_google_link');
        if (! is_array($pending) || ($pending['expires_at'] ?? 0) < now()->timestamp) {
            $request->session()->forget('pending_google_link');

            return response()->json([
                'data' => ['pending' => false],
            ]);
        }

        return response()->json([
            'data' => [
                'pending' => true,
                'email' => $pending['email'],
            ],
        ]);
    }

    public function confirmLink(Request $request): JsonResponse
    {
        $request->validate([
            'password' => ['required', 'string'],
        ]);

        $pending = $request->session()->get('pending_google_link');
        if (! is_array($pending) || ($pending['expires_at'] ?? 0) < now()->timestamp) {
            $request->session()->forget('pending_google_link');

            return response()->json(['message' => 'Google linking session expired. Please try again.'], 422);
        }

        $customer = Customer::find($pending['customer_id']);
        if (! $customer || $customer->status !== 'active' || $customer->password === null) {
            $request->session()->forget('pending_google_link');

            return response()->json(['message' => 'Unable to verify existing account.'], 422);
        }

        if (! Hash::check((string) $request->input('password'), $customer->password)) {
            return response()->json([
                'message' => 'Incorrect password for this account.',
                'errors' => ['password' => ['The password entered does not match this account.']],
            ], 422);
        }

        $oldSessionId = $request->session()->getId();

        DB::transaction(function () use ($customer, $pending): void {
            $customer->google_id = $pending['google_sub'];
            if (! $customer->email_verified_at) {
                $customer->email_verified_at = now();
            }
            if (! $customer->avatar_url && ! empty($pending['avatar_url'])) {
                $customer->avatar_url = $pending['avatar_url'];
            }
            $customer->save();

            $social = new CustomerSocialAccount([
                'provider' => 'google',
                'provider_email' => $pending['email'],
                'email_verified' => true,
                'avatar_url' => $pending['avatar_url'] ?? null,
            ]);
            $social->customer_id = $customer->id;
            $social->provider_user_id = $pending['google_sub'];
            $social->save();
        });

        $intended = $pending['intended'] ?? '/account';
        $request->session()->forget('pending_google_link');

        Auth::guard('web')->login($customer);
        $request->session()->regenerate();
        CartCalculator::mergeGuestCartIntoCustomer($oldSessionId, $customer);

        return response()->json([
            'data' => [
                'customer' => $customer->fresh()->toApiArray(),
                'redirect' => $intended,
            ],
            'message' => 'Google Sign-In linked to your account.',
        ]);
    }

    public function cancelLink(Request $request): JsonResponse
    {
        $request->session()->forget('pending_google_link');

        return response()->json(['message' => 'Pending Google account link cancelled.']);
    }
}
