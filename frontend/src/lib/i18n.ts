'use client';

import { useCallback, useEffect } from 'react';
import { useAuthStore } from '@/store/auth.store';

export type Lang = 'vi' | 'en';

const DICTIONARY: Record<string, { vi: string; en: string }> = {
  // Common
  'common.refresh': { vi: 'Làm mới', en: 'Refresh' },
  'common.save': { vi: 'Lưu', en: 'Save' },
  'common.cancel': { vi: 'Hủy', en: 'Cancel' },
  'common.close': { vi: 'Đóng', en: 'Close' },
  'common.logout': { vi: 'Đăng xuất', en: 'Sign out' },
  'common.home': { vi: 'Trang chủ', en: 'Home' },
  'common.all': { vi: 'Tất cả', en: 'All' },
  'common.loading': { vi: 'Đang tải...', en: 'Loading...' },
  'common.processing': { vi: 'Đang xử lý...', en: 'Processing...' },
  'common.greenPoints': { vi: 'Điểm Xanh', en: 'Green Points' },
  'common.pointsUnit': { vi: 'điểm', en: 'pts' },
  'common.battery': { vi: 'Pin', en: 'Battery' },
  'common.hub': { vi: 'Trạm', en: 'Hub' },

  // Auth & Public Home
  'auth.login': { vi: 'Đăng nhập', en: 'Sign in' },
  'auth.loggingIn': { vi: 'Đang đăng nhập...', en: 'Signing in...' },
  'auth.register': { vi: 'Đăng ký', en: 'Sign up' },
  'auth.registerNow': { vi: 'Đăng ký ngay', en: 'Sign up now' },
  'auth.loginSubtitle': {
    vi: 'Khu đô thị ĐHQG-HCM • Đăng nhập hệ thống',
    en: 'VNU-HCM Campus • Sign in to your account',
  },
  'auth.phone': { vi: 'Số điện thoại', en: 'Phone number' },
  'auth.password': { vi: 'Mật khẩu', en: 'Password' },
  'auth.forgotPassword': { vi: 'Quên mật khẩu?', en: 'Forgot password?' },
  'auth.noAccount': { vi: 'Chưa có tài khoản sinh viên?', en: "Don't have a student account?" },
  'auth.hasAccount': { vi: 'Đã có tài khoản?', en: 'Already have an account?' },
  'auth.registerTitle': { vi: 'Đăng ký tài khoản', en: 'Create an account' },
  'auth.registerSubtitle': {
    vi: 'Tạo tài khoản di chuyển xanh tại ĐHQG-HCM',
    en: 'Start your green commute at VNU-HCM',
  },
  'auth.verifyOtpTitle': { vi: 'Xác thực mã OTP', en: 'Verify OTP Code' },
  'auth.fullNameRequired': { vi: 'Họ và tên *', en: 'Full name *' },
  'auth.phoneRequired': { vi: 'Số điện thoại *', en: 'Phone number *' },
  'auth.emailOptional': { vi: 'Email (tùy chọn)', en: 'Email (optional)' },
  'auth.passwordMin': { vi: 'Mật khẩu * (tối thiểu 8 ký tự)', en: 'Password * (min 8 characters)' },
  'auth.newPasswordMin': { vi: 'Mật khẩu mới * (tối thiểu 8 ký tự)', en: 'New password * (min 8 characters)' },
  'auth.continueOtp': { vi: 'Tiếp tục — Nhận mã OTP', en: 'Continue — Get OTP' },
  'auth.sendingOtp': { vi: 'Đang gửi OTP...', en: 'Sending OTP...' },
  'auth.otpLabel': { vi: 'Mã OTP (6 chữ số) *', en: '6-digit OTP code *' },
  'auth.devOtpBanner': { vi: 'Mã OTP dùng thử', en: 'Test OTP Code' },
  'auth.confirmCreate': { vi: 'Xác nhận & Tạo tài khoản', en: 'Verify & Create Account' },
  'auth.verifying': { vi: 'Đang xác thực...', en: 'Verifying...' },
  'auth.editInfo': { vi: '← Sửa thông tin', en: '← Edit details' },
  'auth.resendOtp': { vi: 'Gửi lại OTP', en: 'Resend OTP' },
  'auth.forgotTitle': { vi: 'Quên mật khẩu', en: 'Reset password' },
  'auth.forgotStep1Sub': {
    vi: 'Nhập số điện thoại đã đăng ký để nhận mã xác thực',
    en: 'Enter your registered phone number to receive an OTP',
  },
  'auth.getOtp': { vi: 'Nhận mã OTP', en: 'Send OTP' },
  'auth.resetBtn': { vi: 'Đặt lại mật khẩu', en: 'Reset password' },
  'auth.updating': { vi: 'Đang cập nhật...', en: 'Updating...' },
  'auth.changePhone': { vi: 'Đổi số điện thoại', en: 'Change phone' },
  'auth.backToLogin': { vi: 'Quay lại đăng nhập', en: 'Back to sign in' },
  'home.guestBanner': {
    vi: 'Bạn đang xem ở chế độ khách. Đăng nhập để đặt xe & tích Điểm Xanh.',
    en: 'Browsing as guest. Sign in to reserve vehicles & earn Green Points.',
  },
  'home.loadingHubs': { vi: 'Đang tải mạng lưới trạm...', en: 'Loading hub network...' },
  'home.campusAddress': { vi: 'Khu đô thị ĐHQG-HCM', en: 'VNU-HCM Urban Area' },
  'home.fullPct': { vi: 'lấp đầy', en: 'occupied' },
  'home.liveSlots': { vi: 'Sơ đồ chỗ đỗ trực tiếp', en: 'Live parking layout' },
  'home.slotsUnit': { vi: 'chỗ', en: 'slots' },
  'home.loginToReserve': { vi: 'Đăng nhập để đặt', en: 'Sign in to book' },

  // Student Shell Nav
  'nav.map': { vi: 'Bản đồ', en: 'Map' },
  'nav.trips': { vi: 'Hoạt động', en: 'Activity' },
  'nav.charging': { vi: 'Trạm sạc', en: 'Charging' },
  'nav.wallet': { vi: 'Ví & Điểm', en: 'Wallet' },
  'nav.profile': { vi: 'Cá nhân', en: 'Profile' },

  // Operator Shell Nav
  'op.nav.dashboard': { vi: 'Tổng quan vận hành', en: 'Operations Overview' },
  'op.nav.hubs': { vi: 'Quản lý Hub & Đội xe', en: 'Hubs & Fleet' },
  'op.nav.charging': { vi: 'Điều phối sạc', en: 'Smart Charging' },
  'op.nav.redistribution': { vi: 'Điều chuyển xe', en: 'Redistribution' },
  'op.nav.incidents': { vi: 'Xử lý sự cố', en: 'Incidents' },
  'op.nav.incentives': { vi: 'Chính sách Điểm Xanh', en: 'Green Incentives' },
  'op.nav.simulator': { vi: 'Mô phỏng IoT', en: 'IoT Simulation' },
  'op.nav.simulation': { vi: 'Mô phỏng kịch bản', en: 'Scenario Simulation' },
  'op.nav.analytics': { vi: 'Phân tích & Dự báo', en: 'Analytics & Forecast' },
  'op.nav.users': { vi: 'Tài khoản vận hành', en: 'Operator Accounts' },
  'op.publicHome': { vi: 'Giao diện người dùng', en: 'User View' },
  'op.topbarSub': { vi: 'Hệ thống vận hành · ĐHQG-HCM', en: 'Operations · VNU-HCM' },

  // Map
  'map.title': { vi: 'Bản đồ ĐHQG-HCM (OpenStreetMap)', en: 'VNU-HCM Map (OpenStreetMap)' },
  'map.loading': { vi: 'Đang tải bản đồ...', en: 'Loading map...' },
  'map.free': { vi: 'Thoáng', en: 'Available' },
  'map.busy': { vi: 'Đông', en: 'Busy' },
  'map.overloaded': { vi: 'Quá tải', en: 'Overloaded' },
  'map.type': { vi: 'Khu vực', en: 'Area' },
  'map.occupancy': { vi: 'Lấp đầy', en: 'Occupancy' },
  'map.reportIncident': { vi: 'Báo cáo sự cố', en: 'Report Issue' },
  'map.availVehicles': { vi: 'Xe sẵn sàng', en: 'Available Vehicles' },
  'map.availSlots': { vi: 'Chỗ đỗ trống', en: 'Free Slots' },
  'map.availChargers': { vi: 'Trụ sạc trống', en: 'Free Chargers' },
  'map.returnIncentive': { vi: 'Ưu đãi khi trả xe tại đây', en: 'Return-here perks' },
  'map.discount': { vi: 'Giảm', en: 'Save' },
  'map.discountTripSuffix': { vi: 'phí chuyến', en: 'off trip fare' },
  'map.andBonus': { vi: '& thưởng', en: '& earn' },
  'map.slotsHeader': { vi: 'Sơ đồ bãi đỗ', en: 'Parking Layout' },
  'map.slotsSub': { vi: 'Chọn ô trống để đặt chỗ', en: 'Select an available slot to reserve' },
  'map.slotFree': { vi: 'Trống', en: 'Available' },
  'map.slotHeld': { vi: 'Đang giữ', en: 'Held' },
  'map.slotOccupied': { vi: 'Đã kín', en: 'Occupied' },
  'map.slotConfirmTitle': { vi: 'Xác nhận đặt chỗ đỗ xe cá nhân', en: 'Confirm Private Parking Slot' },
  'map.slotConfirmDesc': {
    vi: 'Chỗ đỗ sẽ được giữ tối đa 15 phút để bạn đưa xe cá nhân vào bãi.',
    en: 'This slot will be held for up to 15 minutes for your private vehicle.',
  },
  'map.slotConfirmBtn': { vi: 'Xác nhận đặt giữ', en: 'Confirm Hold' },
  'map.rentConfirmTitle': { vi: 'Xác nhận thuê xe', en: 'Confirm Vehicle Rental' },
  'map.rentConfirmVehicle': { vi: 'Phương tiện', en: 'Vehicle' },
  'map.rentConfirmRate': { vi: 'Bảng giá', en: 'Pricing' },
  'map.rentConfirmNote': {
    vi: 'Cước phí sẽ bắt đầu tính ngay sau khi xe được mở khóa.',
    en: 'Billing begins as soon as the vehicle is unlocked.',
  },
  'map.rentMinBalanceWarn': {
    vi: 'Số dư ví tối thiểu để thuê xe là 20.000đ.',
    en: 'Minimum wallet balance required to rent is 20,000₫.',
  },
  'map.rentConfirmBtn': { vi: 'Xác nhận mở khóa', en: 'Confirm Unlock' },
  'map.vehiclesHeader': { vi: 'Xe tại trạm', en: 'Vehicles Here' },
  'map.noVehicles': {
    vi: 'Hiện chưa có xe dùng chung sẵn sàng tại trạm này.',
    en: 'No shared vehicles are currently available at this hub.',
  },
  'map.reserve15m': { vi: 'Đặt giữ 15p', en: 'Hold 15 min' },
  'map.reserving': { vi: 'Đang giữ...', en: 'Holding...' },
  'map.unlockNow': { vi: 'Thuê ngay', en: 'Rent Now' },
  'map.unlocking': { vi: 'Đang mở...', en: 'Unlocking...' },
  'map.chargerLabel': { vi: 'Sạc', en: 'Charge' },

  // Trips / Activity
  'trips.title': { vi: 'Hoạt động', en: 'Activity' },
  'trips.ongoing': { vi: 'Đang di chuyển', en: 'Ongoing Trip' },
  'trips.startedAt': { vi: 'Bắt đầu lúc', en: 'Started at' },
  'trips.minutes': { vi: 'phút', en: 'min' },
  'trips.selectEndHub': { vi: 'Chọn trạm trả xe *', en: 'Select Return Hub *' },
  'trips.selectEndSlot': { vi: 'Vị trí đỗ (không bắt buộc)', en: 'Parking slot (optional)' },
  'trips.noSpecificSlot': { vi: 'Tự chọn ô trống bất kỳ', en: 'Any available slot' },
  'trips.endConfirmTitle': { vi: 'Xác nhận trả xe & thanh toán', en: 'Confirm Return & Payment' },
  'trips.endConfirmHub': { vi: 'Trạm trả xe', en: 'Return hub' },
  'trips.endConfirmSlot': { vi: 'Vị trí đỗ', en: 'Parking slot' },
  'trips.endConfirmEstFare': { vi: 'Cước tạm tính', en: 'Estimated fare' },
  'trips.endConfirmEstPay': { vi: 'Dự kiến trừ ví', en: 'Estimated wallet charge' },
  'trips.endConfirmIncentiveNote': {
    vi: 'Ưu đãi trả xe tại trạm (nếu có) sẽ được tự động trừ thêm khi chốt đơn.',
    en: 'Any eligible return-hub discount will be automatically applied upon checkout.',
  },
  'trips.endConfirmBtn': { vi: 'Xác nhận trả xe', en: 'Confirm & Pay' },
  'trips.goBack': { vi: 'Quay lại', en: 'Go Back' },
  'trips.hasChargerTag': { vi: '⚡ Có trụ sạc', en: '⚡ With charger' },
  'trips.useGreenPoints': { vi: 'Dùng Điểm Xanh (hiện có:', en: 'Apply Green Points (available:' },
  'trips.pointsScaleZero': { vi: '0 điểm', en: '0 pts' },
  'trips.pointsScaleMax': { vi: 'Tối đa', en: 'Max' },
  'trips.pointsUsing': { vi: 'Dùng', en: 'Using' },
  'trips.pointsRate': { vi: '1 điểm = 100đ', en: '1 pt = 100₫' },
  'trips.endAndPay': { vi: 'Trả xe & Thanh toán', en: 'End Trip & Pay' },
  'trips.settling': { vi: 'Đang thanh toán...', en: 'Completing...' },
  'trips.activeReservations': { vi: 'Đang đặt chỗ', en: 'Active Reservations' },
  'trips.noReservations': {
    vi: 'Bạn không có đơn đặt xe hoặc chỗ đỗ nào đang chờ.',
    en: 'You have no active vehicle or parking reservations.',
  },
  'trips.privateParkingLabel': { vi: 'Đỗ xe cá nhân', en: 'Private Parking' },
  'trips.rentalLabel': { vi: 'Thuê xe', en: 'Vehicle Rental' },
  'trips.slotPrefix': { vi: 'Ô', en: 'Slot' },
  'trips.heldUntil': { vi: 'Giữ đến', en: 'Held until' },
  'trips.unlockAndGo': { vi: 'Mở khóa & Đi ngay', en: 'Unlock & Ride' },
  'trips.checkIn': { vi: 'Xác nhận vào bãi', en: 'Confirm Parking' },
  'trips.checkOut': { vi: 'Xác nhận rời bãi', en: 'Leave Parking' },
  'trips.history': { vi: 'Lịch sử chuyến đi', en: 'Trip History' },
  'trips.noHistory': { vi: 'Chưa có chuyến đi nào hoàn thành.', en: 'No completed trips yet.' },
  'trips.tripPrefix': { vi: 'Chuyến', en: 'Trip' },
  'trips.receiptTitle': { vi: 'Hóa đơn chuyến', en: 'Trip Receipt' },
  'trips.receiptDuration': { vi: 'Thời gian / Quãng đường', en: 'Duration / Distance' },
  'trips.receiptBaseCost': { vi: 'Cước gốc', en: 'Base fare' },
  'trips.receiptReturnDiscount': { vi: 'Ưu đãi trả xe', en: 'Return hub discount' },
  'trips.receiptPointsUsed': { vi: 'Khấu trừ Điểm Xanh', en: 'Green Points applied' },
  'trips.receiptWalletPay': { vi: 'Thanh toán từ ví', en: 'Paid from wallet' },
  'trips.receiptPointsEarned': { vi: 'Điểm Xanh tích lũy mới', en: 'Green Points earned' },
  'trips.receiptAutoCharge': {
    vi: '⚡ Xe có pin dưới 30% nên đã được hệ thống tự động đưa vào hàng đợi sạc.',
    en: '⚡ Battery is below 30% — the vehicle has been automatically queued for charging.',
  },
  'trips.closeReceipt': { vi: 'Đóng hóa đơn', en: 'Close Receipt' },

  // Charging
  'charging.title': { vi: 'Sạc xe thông minh', en: 'Smart Charging' },
  'charging.subtitle': {
    vi: 'Giá sạc xe cá nhân: 3.500đ/kWh · Giờ thấp điểm 22h–06h có ưu đãi',
    en: 'Private charging rate: 3,500₫/kWh · Off-peak savings 22:00–06:00',
  },
  'charging.activeSessions': { vi: 'Phiên sạc hiện tại', en: 'Active Sessions' },
  'charging.priorityScore': { vi: 'Mức ưu tiên', en: 'Priority' },
  'charging.chargingNow': { vi: 'Đang sạc', en: 'Charging' },
  'charging.queued': { vi: 'Đang chờ', en: 'Queued' },
  'charging.chargerPoint': { vi: 'Trụ sạc', en: 'Charger' },
  'charging.stopAndPay': { vi: 'Dừng sạc sớm', en: 'Stop Charging Early' },
  'charging.cancelQueue': { vi: 'Hủy chờ & Hoàn tiền', en: 'Leave Queue & Refund' },
  'charging.paidBadge': { vi: 'Đã thanh toán', en: 'Paid' },
  'charging.prepayTitle': { vi: 'Tạm tính chi phí sạc', en: 'Estimated Charging Cost' },
  'charging.estEnergy': { vi: 'Lượng pin cần sạc', en: 'Charge needed' },
  'charging.estFee': { vi: 'Phí tạm tính', en: 'Estimated fee' },
  'charging.baseFee': { vi: 'Giá gốc', en: 'Base cost' },
  'charging.offPeakDiscount': { vi: 'Ưu đãi giờ thấp điểm', en: 'Off-peak discount' },
  'charging.totalPay': { vi: 'Tổng thanh toán', en: 'Total payment' },
  'charging.walletBalance': { vi: 'Số dư ví', en: 'Wallet balance' },
  'charging.offPeakAppliedNote': {
    vi: 'Giá đã bao gồm ưu đãi giờ thấp điểm (22h–06h). Hoàn lại tiền phần chưa sạc nếu hủy hoặc dừng sớm.',
    en: 'Price includes off-peak discount (22:00–06:00). Unused portion is refunded if cancelled or stopped early.',
  },
  'charging.refundNote': {
    vi: 'Hoàn lại tiền phần pin chưa sạc nếu bạn hủy chờ hoặc dừng sớm.',
    en: 'Unused portion is automatically refunded if you cancel or stop early.',
  },
  'charging.payAndQueue': { vi: 'Thanh toán', en: 'Pay' },
  'charging.andQueue': { vi: '& Xếp hàng', en: '& Join Queue' },
  'charging.andQueueVip': { vi: '& Xếp hàng VIP', en: '& Join VIP Queue' },
  'charging.insufficientBalance': {
    vi: 'Số dư ví không đủ để thanh toán trước phí sạc.',
    en: 'Insufficient wallet balance for upfront charging payment.',
  },
  'charging.topUpNow': { vi: 'Nạp tiền ngay →', en: 'Top up now →' },
  'charging.newRequest': { vi: 'Đăng ký sạc xe cá nhân', en: 'Charge Your Private Vehicle' },
  'charging.addVehicleLink': { vi: '+ Thêm xe cá nhân', en: '+ Add private vehicle' },
  'charging.selectVehicle': { vi: 'Chọn xe cá nhân', en: 'Select your vehicle' },
  'charging.selectHub': { vi: 'Chọn trạm sạc', en: 'Select charging hub' },
  'charging.freeChargers': { vi: 'Trụ trống', en: 'Free chargers' },
  'charging.targetBattery': { vi: 'Sạc đến:', en: 'Charge to:' },
  'charging.vipLabel': { vi: 'Gói VIP', en: 'VIP Priority' },
  'charging.vipHint': {
    vi: 'Nâng mức ưu tiên cho xe cá nhân ngang bằng với xe dùng chung, giúp bạn rút ngắn thời gian chờ khi trạm đông. Hiện đang miễn phí trải nghiệm.',
    en: 'Raises your private vehicle to the same priority tier as shared vehicles, shortening your wait during peak hours. Currently free to try.',
  },
  'charging.joinQueue': { vi: 'Thanh toán & Tham gia hàng đợi sạc', en: 'Pay & Join Charging Queue' },
  'charging.joinQueueVip': { vi: 'Thanh toán & Vào hàng đợi VIP', en: 'Pay & Join Priority Queue (VIP)' },
  'charging.hubQueue': { vi: 'Hàng đợi sạc tại trạm', en: 'Hub Charging Queue' },
  'charging.queueEmpty': {
    vi: 'Không có xe đang chờ hoặc đang sạc tại trạm này.',
    en: 'No vehicles are queued or charging at this hub.',
  },
  'charging.history': { vi: 'Lịch sử sạc gần đây', en: 'Recent Charging History' },
  'charging.noVehiclePrompt': {
    vi: 'Bạn chưa khai báo xe điện cá nhân. Vào mục Cá nhân để thêm xe trước khi đăng ký sạc.',
    en: 'You have not added a private vehicle yet. Go to Profile to register one first.',
  },
  'charging.toTarget': { vi: 'đến', en: 'to' },

  // Wallet
  'wallet.balance': { vi: 'Số dư ví', en: 'Wallet Balance' },
  'wallet.pointsUsageHint': { vi: 'Dùng để giảm giá chuyến đi', en: 'Redeem for trip discounts' },
  'wallet.customPlaceholder': {
    vi: 'Nhập số tiền (tối thiểu 10.000đ)',
    en: 'Enter amount (min 10,000₫)',
  },
  'wallet.topUp': { vi: 'Nạp tiền', en: 'Top Up' },
  'wallet.creating': { vi: 'Đang tạo...', en: 'Creating...' },
  'wallet.history': { vi: 'Lịch sử giao dịch', en: 'Transaction History' },
  'wallet.tabMoney': { vi: 'Ví tiền', en: 'Wallet' },
  'wallet.tabPoints': { vi: 'Điểm Xanh', en: 'Green Points' },
  'wallet.noTx': { vi: 'Chưa có giao dịch ví nào.', en: 'No wallet transactions yet.' },
  'wallet.noPointsTx': { vi: 'Chưa có lịch sử Điểm Xanh nào.', en: 'No Green Points activity yet.' },
  'wallet.pendingBank': { vi: 'Chờ xác nhận', en: 'Pending' },
  'wallet.txTopup': { vi: 'Nạp tiền vào ví', en: 'Wallet top-up' },
  'wallet.txTrip': { vi: 'Thanh toán chuyến đi', en: 'Trip payment' },
  'wallet.txCharging': { vi: 'Thanh toán sạc xe', en: 'Charging payment' },
  'wallet.txChargingRefund': { vi: 'Hoàn tiền sạc chưa dùng', en: 'Charging refund' },
  'wallet.txPointsTrip': { vi: 'Tích Điểm Xanh · Hoàn thành chuyến đi', en: 'Earned · Completed trip' },
  'wallet.txPointsUsed': { vi: 'Dùng Điểm Xanh · Giảm giá chuyến đi', en: 'Redeemed · Trip discount' },
  'wallet.txPointsEarned': { vi: 'Thưởng Điểm Xanh · Chương trình ưu đãi', en: 'Bonus · Green incentive' },
  'wallet.txOther': { vi: 'Thanh toán dịch vụ', en: 'Service payment' },
  'wallet.qrTitle': { vi: 'Chuyển khoản nhanh VietQR', en: 'Quick Transfer VietQR' },
  'wallet.qrSub': { vi: 'Quét mã bằng ứng dụng ngân hàng bất kỳ', en: 'Scan with any banking app' },
  'wallet.qrGenerating': { vi: 'Đang tạo mã QR...', en: 'Generating QR code...' },
  'wallet.topupSuccessTitle': { vi: 'Nạp tiền thành công!', en: 'Top-up Successful!' },
  'wallet.topupSuccessSub': {
    vi: 'đã được cộng vào ví của bạn.',
    en: 'has been credited to your wallet.',
  },
  'wallet.amount': { vi: 'Số tiền nạp', en: 'Top-up Amount' },
  'wallet.transferCode': { vi: 'Nội dung CK', en: 'Transfer Note' },
  'wallet.expiresIn': { vi: 'Hiệu lực mã QR', en: 'QR Expires In' },
  'wallet.waitingBank': { vi: 'Đang chờ ngân hàng xác nhận giao dịch...', en: 'Waiting for bank confirmation...' },
  'wallet.simulateBtn': {
    vi: '[Giả lập] Xác nhận chuyển khoản thành công',
    en: '[Demo] Confirm Bank Transfer',
  },

  // Profile
  'profile.title': { vi: 'Tài khoản & Cài đặt', en: 'Account & Settings' },
  'profile.myIncidents': { vi: 'Báo cáo sự cố', en: 'Report Issue' },
  'profile.studentInfo': { vi: 'Thông tin sinh viên', en: 'Student Information' },
  'profile.fullName': { vi: 'Họ và tên', en: 'Full Name' },
  'profile.email': { vi: 'Email', en: 'Email' },
  'profile.saveInfo': { vi: 'Lưu thông tin', en: 'Save Profile' },
  'profile.editInfo': { vi: 'Chỉnh sửa thông tin', en: 'Edit profile' },
  'profile.noEmail': { vi: 'Chưa cập nhật email', en: 'No email added' },
  'profile.addBtn': { vi: 'Thêm xe', en: 'Add vehicle' },
  'profile.noVehicles': { vi: 'Chưa có xe cá nhân nào được đăng ký.', en: 'No private vehicles registered yet.' },
  'profile.passwordSub': { vi: 'Bảo vệ tài khoản bằng mật khẩu mạnh', en: 'Keep your account secure' },
  'profile.uiConfig': { vi: 'Tùy chỉnh hiển thị', en: 'Display Preferences' },
  'profile.uiConfigSub': { vi: 'Tự động lưu theo tài khoản', en: 'Automatically synced with your account' },
  'profile.theme': { vi: 'Giao diện', en: 'Theme' },
  'profile.themeLight': { vi: 'Sáng', en: 'Light' },
  'profile.themeDark': { vi: 'Tối', en: 'Dark' },
  'profile.layout': { vi: 'Bố cục', en: 'Layout' },
  'profile.layoutDefault': { vi: 'Mặc định', en: 'Default' },
  'profile.layoutCompact': { vi: 'Thu gọn', en: 'Compact' },
  'profile.language': { vi: 'Ngôn ngữ', en: 'Language' },
  'profile.privateVehicles': { vi: 'Xe của tôi', en: 'My Vehicles' },
  'profile.platePlaceholder': { vi: 'Biển số / Mã xe', en: 'Plate / Vehicle Code' },
  'profile.addVehicle': { vi: 'Thêm xe cá nhân', en: 'Add Private Vehicle' },
  'profile.changePassword': { vi: 'Đổi mật khẩu', en: 'Change Password' },
  'profile.currentPassword': { vi: 'Mật khẩu hiện tại', en: 'Current password' },
  'profile.newPassword': { vi: 'Mật khẩu mới (tối thiểu 8 ký tự)', en: 'New password (min 8 chars)' },
  'profile.updatePassword': { vi: 'Cập nhật mật khẩu', en: 'Update Password' },
  'profile.savedUi': {
    vi: 'Đã lưu cấu hình giao diện vào tài khoản.',
    en: 'Interface settings saved to your account.',
  },
  'profile.savedProfile': { vi: 'Đã cập nhật thông tin cá nhân.', en: 'Profile updated successfully.' },
  'profile.savedPassword': { vi: 'Đổi mật khẩu thành công.', en: 'Password updated successfully.' },
  'profile.addedVehicle': { vi: 'Đã thêm xe điện cá nhân.', en: 'Private vehicle added.' },
  'profile.deletedVehicle': { vi: 'Đã xóa xe cá nhân.', en: 'Private vehicle removed.' },

  // Incidents (Student)
  'incidents.title': { vi: 'Báo cáo sự cố thiết bị', en: 'Report Equipment Issue' },
  'incidents.hub': { vi: 'Trạm xảy ra sự cố', en: 'Affected Hub' },
  'incidents.targetType': { vi: 'Loại thiết bị', en: 'Equipment Type' },
  'incidents.severity': { vi: 'Mức độ', en: 'Severity' },
  'incidents.target': { vi: 'Chọn thiết bị cụ thể *', en: 'Select Specific Equipment *' },
  'incidents.targetPlaceholder': { vi: '-- Chọn thiết bị --', en: '-- Select equipment --' },
  'incidents.description': { vi: 'Mô tả chi tiết *', en: 'Detailed Description *' },
  'incidents.descPlaceholder': {
    vi: 'Ví dụ: Phanh trước bị lỏng hoặc đầu sạc không vào điện...',
    en: 'E.g. Loose front brake or charger connector not working...',
  },
  'incidents.submit': { vi: 'Gửi báo cáo sự cố', en: 'Submit Issue Report' },
  'incidents.submitted': { vi: 'Đã gửi báo cáo sự cố thành công!', en: 'Issue report submitted successfully!' },
  'incidents.myHistory': { vi: 'Lịch sử báo cáo của bạn', en: 'Your Reported Issues' },
  'incidents.empty': { vi: 'Bạn chưa gửi báo cáo sự cố nào.', en: 'You have not reported any issues yet.' },
};

const VEHICLE_TYPE_LABELS: Record<string, { vi: string; en: string }> = {
  E_BIKE: { vi: 'Xe đạp điện', en: 'E-Bike' },
  E_MOTO: { vi: 'Xe máy điện', en: 'E-Motorbike' },
};

const HUB_TYPE_LABELS: Record<string, { vi: string; en: string }> = {
  METRO: { vi: 'Ga Metro', en: 'Metro Station' },
  DORM: { vi: 'Ký túc xá', en: 'Dormitory' },
  CAMPUS: { vi: 'Giảng đường', en: 'Campus' },
  SERVICE: { vi: 'Dịch vụ', en: 'Service' },
};

const HUB_HEALTH_LABELS: Record<string, { vi: string; en: string }> = {
  NORMAL: { vi: 'Ổn định', en: 'Normal' },
  OVERLOADED: { vi: 'Quá tải', en: 'Overloaded' },
  LOW_FLEET: { vi: 'Thiếu xe', en: 'Low Fleet' },
  CHARGING_CONGESTED: { vi: 'Ùn ứ sạc', en: 'Charging Busy' },
};

export function formatHubHealth(status: string, lang: Lang): string {
  return HUB_HEALTH_LABELS[status]?.[lang] ?? status;
}

export function formatSlotStatus(status: string, lang: Lang): string {
  if (status === 'AVAILABLE') return lang === 'en' ? 'Free' : 'Trống';
  if (status === 'OCCUPIED') return lang === 'en' ? 'Occupied' : 'Có xe';
  return STATUS_LABELS[status]?.[lang] ?? status;
}

export function formatOwnership(ownership: string, lang: Lang): string {
  if (ownership === 'SHARED') return lang === 'en' ? 'Shared' : 'Xe dùng chung';
  if (ownership === 'PRIVATE') return lang === 'en' ? 'Private' : 'Xe cá nhân';
  return ownership;
}

const STATUS_LABELS: Record<string, { vi: string; en: string }> = {
  AVAILABLE: { vi: 'Sẵn sàng', en: 'Available' },
  RESERVED: { vi: 'Đã giữ chỗ', en: 'Reserved' },
  IN_USE: { vi: 'Đang sử dụng', en: 'In Use' },
  CHARGING: { vi: 'Đang sạc', en: 'Charging' },
  MAINTENANCE: { vi: 'Đang bảo trì', en: 'Maintenance' },
  OCCUPIED: { vi: 'Đang đỗ', en: 'Occupied' },
  FAULT: { vi: 'Đang lỗi', en: 'Out of Order' },
  QUEUED: { vi: 'Đang chờ', en: 'Queued' },
  COMPLETED: { vi: 'Hoàn thành', en: 'Completed' },
  INTERRUPTED: { vi: 'Đã dừng', en: 'Stopped' },
  CONFIRMED: { vi: 'Đang giữ chỗ', en: 'Confirmed' },
  CHECKED_IN: { vi: 'Đã vào bãi', en: 'Checked In' },
  CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
  EXPIRED: { vi: 'Hết hạn', en: 'Expired' },
  OPEN: { vi: 'Chờ tiếp nhận', en: 'Open' },
  IN_PROGRESS: { vi: 'Đang xử lý', en: 'In Progress' },
  RESOLVED: { vi: 'Đã xử lý', en: 'Resolved' },
};

const SEVERITY_LABELS: Record<string, { vi: string; en: string }> = {
  LOW: { vi: 'Nhẹ', en: 'Low' },
  MEDIUM: { vi: 'Trung bình', en: 'Medium' },
  HIGH: { vi: 'Nghiêm trọng', en: 'High' },
};

const TARGET_TYPE_LABELS: Record<string, { vi: string; en: string }> = {
  VEHICLE: { vi: 'Xe điện', en: 'Electric Vehicle' },
  CHARGING_POINT: { vi: 'Trụ sạc', en: 'Charging Point' },
  PARKING_SLOT: { vi: 'Chỗ đỗ xe', en: 'Parking Slot' },
};

export function formatVehicleType(type: string, lang: Lang): string {
  return VEHICLE_TYPE_LABELS[type]?.[lang] ?? type;
}

export function formatHubType(type: string, lang: Lang): string {
  return HUB_TYPE_LABELS[type]?.[lang] ?? type;
}

export function formatStatus(status: string, lang: Lang): string {
  return STATUS_LABELS[status]?.[lang] ?? status;
}

export function formatSeverity(severity: string, lang: Lang): string {
  return SEVERITY_LABELS[severity]?.[lang] ?? severity;
}

export function formatTargetType(type: string, lang: Lang): string {
  return TARGET_TYPE_LABELS[type]?.[lang] ?? type;
}

export function formatTripRate(type: string, lang: Lang): string {
  if (type === 'E_MOTO') {
    return lang === 'en' ? 'Base 5,000₫ · 1,000₫/min' : 'Khởi điểm 5.000đ · 1.000đ/phút';
  }
  return lang === 'en' ? 'Base 2,000₫ · 500₫/min' : 'Khởi điểm 2.000đ · 500đ/phút';
}

export function formatCurrency(amount: number, lang: Lang): string {
  return `${Math.round(amount).toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')}${lang === 'en' ? '₫' : 'đ'}`;
}

export function formatShortTime(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

export function formatRemainingMinutes(iso: string, lang: Lang): string {
  const diffMs = new Date(iso).getTime() - Date.now();
  const mins = Math.ceil(diffMs / 60000);
  if (mins <= 0) return lang === 'en' ? 'Expired' : 'Hết hạn';
  return lang === 'en' ? `${mins} min left` : `Còn ${mins} phút`;
}

export function formatPhoneDisplay(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return phone;
}

export function useLanguage(): Lang {
  const storeLang = useAuthStore((s) => s.language);
  const setLanguage = useAuthStore((s) => s.setLanguage);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem('language');
    if ((saved === 'en' || saved === 'vi') && saved !== storeLang) {
      void setLanguage(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return storeLang;
}

export function useT() {
  const lang = useLanguage();
  const t = useCallback(
    (key: string, fallback?: string): string => {
      const entry = DICTIONARY[key];
      if (!entry) return fallback ?? key;
      return entry[lang] ?? entry.vi;
    },
    [lang],
  );
  return { t, lang };
}
