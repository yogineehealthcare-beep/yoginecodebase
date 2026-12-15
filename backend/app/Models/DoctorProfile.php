<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DoctorProfile extends Model
{
    protected $fillable = [
        'section_heading',
        'intro_text',
        'full_name',
        'designation',
        'qualifications',
        'specializations',
        'experience',
        'biography',
        'formulation_role',
        'credentials',
        'photo_path',
        'is_visible',
    ];

    protected function casts(): array
    {
        return [
            'is_visible' => 'boolean',
        ];
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'sectionHeading' => $this->section_heading ?? 'Formulated Under Ayurvedic Guidance',
            'introText' => $this->intro_text ?? '',
            'fullName' => $this->full_name,
            'designation' => $this->designation ?? '',
            'qualifications' => $this->qualifications ?? '',
            'specializations' => $this->specializations ?? '',
            'experience' => $this->experience ?? '',
            'biography' => $this->biography ?? '',
            'formulationRole' => $this->formulation_role ?? '',
            'credentials' => $this->credentials ?? '',
            'photoPath' => $this->photo_path,
            'photoUrl' => Banner::resolveMediaUrl($this->photo_path),
            'isVisible' => (bool) $this->is_visible,
            'createdAt' => $this->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }
}
